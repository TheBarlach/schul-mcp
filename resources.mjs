import { createHash } from "node:crypto";
import { extractText } from "./packages/itslearning-mcp/src/files/extract.ts";
const sdu = "https://sdu.itslearning.com";
const resource = "https://resource.itslearning.com";
const storage = [
	"https://filerepository.itslearning.com",
	"https://filecache.itslearning.com",
];
function safeURL(raw) {
	try {
		const u = new URL(raw);
		if (
			u.username ||
			u.password ||
			![sdu, resource, ...storage].includes(u.origin)
		)
			return;
		if (
			/delete|remove|submit|publish|logout|signin|password|register|edit|create|attempt|activate|(?:^|\/)(?:add|start|save|send|post|join|leave|update)\b/i.test(
				decodeURIComponent(u.pathname),
			)
		)
			return;
		if (
			[...u.searchParams.keys()].some((k) =>
				/action|returnurl|redirect|callback|delete|submit|command|method/i.test(
					k,
				),
			)
		)
			return;
		return u;
	} catch {
		return;
	}
}
export function fileURL(raw) {
	const u = safeURL(raw);
	return (
		!!u &&
		(storage.includes(u.origin) ||
			/\.(?:pdf|docx)$|^\/(?:proxy\/)?downloadredirect\.ashx$|^\/file\/download(?:\/|$)/i.test(
				u.pathname,
			))
	);
}
// Expose the shape of an unrecognised internal link, never its raw URL or values.
export function routeShape(raw) {
	try {
		const u = new URL(raw);
		if (u.origin !== sdu || u.username || u.password) return;
		const name = (s) =>
			/^[a-z][a-z_-]{0,46}(?:\.aspx|\.ashx)?$/i.test(s) &&
			!/token|signature|secret|password|session|authorization|cookie|email/i.test(
				s,
			)
				? s
				: ":masked";
		return {
			path: u.pathname
				.split("/")
				.slice(0, 8)
				.map((x) => (x ? name(x) : ""))
				.join("/"),
			keys: [...u.searchParams.keys()].slice(0, 18).map(name),
			fragment: !!u.hash,
		};
	} catch {
		return;
	}
}
export function viewerTarget(raw, depth = 0) {
	try {
		const u = new URL(raw);
		if (u.origin !== sdu || u.username || u.password || depth > 2) return;
		if (u.pathname.toLowerCase() === "/contentarea/contentarea.aspx") {
			const entries = [...u.searchParams];
			const targets = entries.filter(([key]) => /^texturl$/i.test(key));
			if (targets.length) {
				if (targets.length !== 1 || u.hash) return;
				if (
					entries.some(
						([key, value]) =>
							!/^texturl$/i.test(key) &&
							(!/^location(id|type)$/i.test(key) || !/^\d{1,15}$/.test(value)),
					)
				)
					return;
				const inner = new URL(targets[0][1], sdu + "/");
				return viewerTarget(inner.href, depth + 1);
			}
		}
		if (/^\/(?:main|index)\.aspx$/i.test(u.pathname)) {
			const entries = [...u.searchParams];
			if (entries.length !== 1 || !/^texturl$/i.test(entries[0][0])) return;
			const inner = new URL(entries[0][1], sdu + "/");
			return viewerTarget(inner.href, depth + 1);
		}
		if (
			!/^\/(?:LearningToolElement\/(?:ViewLearningToolElement|View)|CustomActivity\/(?:CustomActivityOverview|ViewCustomActivity)|File\/(?:View|ViewFile)|Assignment\/(?:ViewAssignment|Assignment|View|AssignmentOverview)|Course\/(?:ViewCourseElement|Pages\/ViewCourseElement)|CourseElement\/ViewCourseElement|ContentArea\/ContentArea|Resource\/(?:View|ViewResource)|Reports?\/(?:Overview|CourseReport)|Folder\/ViewFolder|Page\/ViewPage|LearningPath\/ViewLearningPath|Test\/ViewTest)\.aspx$/i.test(
				u.pathname,
			) &&
			!/^\/(?:courses?\/\d+\/)?(?:resources?|assignments?|tasks?|elements?)\/(?:view\/)?\d+\/?$/i.test(
				u.pathname,
			)
		)
			return;
		if (
			u.hash &&
			!/^#(?:\d+|overview|resources|details|content|top)$/i.test(u.hash)
		)
			return;
		// Only navigation hints are disposable. Unknown actions are rejected.
		for (const k of [...u.searchParams.keys()]) {
			if (/^(?:returnurl|backurl|referrer|referer|returnto|fromurl)$/i.test(k))
				u.searchParams.delete(k);
		}
		if (!safeURL(u.href)) return;
		for (const [k, v] of u.searchParams) {
			if (
				/^(?:locationtype|type|elementtype|from|source|view|viewmode|mode|context|origin)$/i.test(
					k,
				) &&
				/^(course|folder|element|file|assignment|learningtoolelement|resources?|plans?|planner|dashboard|overview|view|read|default|details|contentarea|coursefolder|courseoverview)$/i.test(
					v,
				)
			)
				continue;
			if (
				/^(?:isfolder|isplanner|inframe|showtitle|isembedded|ispreview|fromfolder|fromplanner|fromcourse|fromplan|openinnewwindow|inpopup|isstandalone|isexternal|isreadonly|preview|readOnly|showbackbutton|useiframe|embedded|isfromfolder|showbreadcrumb|showbreadcrumbs|newwindow|isnewwindow|showmenu)$/i.test(
					k,
				) &&
				/^(true|false|1|0)$/i.test(v)
			)
				continue;
			if (
				/^(?:[a-z_]{0,45}id|version|page|locationtype|type|elementtype|contexttype|viewmode|folder|position|index|timestamp)$/i.test(
					k,
				) &&
				/^\d{1,15}$/.test(v)
			)
				continue;
			if (
				/^(?:element|resource|learningtool|course|assignment|learningtoolelement)id$/i.test(
					k,
				) &&
				/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v)
			)
				continue;
			return;
		}
		return u.href;
	} catch {
		return;
	}
}
export function resourcePage(raw) {
	return !!viewerTarget(raw);
}
export async function collect(page, readFrame, clean, studyUrl) {
	if (!(await readFrame(page.mainFrame(), true))) return [];
	const items = new Map();
	for (const f of page.frames()) {
		if (
			f !== page.mainFrame() &&
			!(await f
				.frameElement()
				.then((e) => e.isVisible())
				.catch(() => false))
		)
			continue;
		if (
			!(await readFrame(f, true)) &&
			!/^https:\/\/resource\.itslearning\.com\/File\/View\.aspx(?:\?|$)/i.test(
				f.url(),
			)
		)
			continue;
		const rows = await f
			.evaluate(() => {
				if (
					location.origin !== "https://sdu.itslearning.com" &&
					!(
						location.origin === "https://resource.itslearning.com" &&
						/^\/file\/view\.aspx$/i.test(location.pathname)
					)
				)
					return [];
				if (
					document.querySelector("input[type=password]:not([hidden])") &&
					location.origin !== "https://sdu.itslearning.com"
				)
					return [];
				const selector =
					"a,button,[role=link],[role=button],[data-href],[data-url],[onclick],iframe[src],embed[src],object[data],td,li";
				const rows = [];
				for (const el of document.querySelectorAll(selector)) {
					if (
						!el.getClientRects().length ||
						getComputedStyle(el).visibility !== "visible" ||
						el.closest("[hidden],[aria-hidden=true]")
					)
						continue;
					const label = (
						el.innerText?.trim() ||
						el.getAttribute("aria-label") ||
						el.title ||
						el.querySelector("img")?.alt ||
						""
					)
						.replace(/\s+/g, " ")
						.slice(0, 200);
					const raw =
						(el.matches(
							'a[href]:not([href^="#"]):not([href^="javascript:"])',
						) &&
							el.getAttribute("href")) ||
						el.dataset.href ||
						el.dataset.url ||
						el.getAttribute("href") ||
						el.getAttribute("src") ||
						el.getAttribute("data");
					let href = "";
					try {
						if (raw && !raw.startsWith("#"))
							href = new URL(raw, document.baseURI).href;
					} catch {}
					if (
						el.matches("td,li") &&
						!raw &&
						el.querySelector("a,button,[role=link],[role=button]")
					)
						continue;
					rows.push([
						label,
						href,
						el.tagName.toLowerCase(),
						!!el.closest("form"),
					]);
				}
				return rows;
			})
			.catch(() => []);
		for (const [label, raw, tag, form] of rows) {
			const href = viewerTarget(raw) || raw;
			const isFile = fileURL(href);
			const open =
				href !== page.url() && (resourcePage(href) || studyUrl(href));
			if (
				!isFile &&
				!open &&
				!/\.pdf|\.docx|assignment|hand.in|course description|exam schedule|aflevering|reports?|final project|students.? files/i.test(
					label,
				)
			)
				continue;
			if (!label && !isFile) continue;
			if (
				form &&
				tag === "button" &&
				!isFile &&
				!open &&
				/^(submit|save|send|aflever)$/i.test(label)
			)
				continue;
			const kind = isFile ? "file" : open ? "page" : "manual";
			const id = createHash("sha256")
				.update(kind === "manual" ? tag + label : href)
				.digest("hex")
				.slice(0, 16);
			if (!items.has(id))
				items.set(id, {
					id,
					kind,
					label: clean(label || "Embedded file"),
					tag,
					href: kind === "manual" ? null : href,
					route: kind === "manual" ? routeShape(raw) : undefined,
					reason:
						kind !== "manual"
							? undefined
							: !href
								? "NO_DIRECT_LINK"
								: href.startsWith("javascript:")
									? "SCRIPT_CONTROL"
									: href.startsWith(sdu + "/")
										? "UNSUPPORTED_SDU_ROUTE"
										: "OTHER_ORIGIN",
				});
		}
	}
	return [...items.values()];
}
export async function fileText(request, href) {
	for (let i = 0; i < 6; i++) {
		if (!fileURL(href)) throw Error("UNSUPPORTED_FILE_HOST_OR_PATH");
		const res = await request.get(href, { maxRedirects: 0, timeout: 15000 });
		try {
			const status = res.status();
			if (
				[301, 302, 303, 307, 308].includes(status) &&
				res.headers().location
			) {
				href = new URL(res.headers().location, href).href;
				continue;
			}
			if (status !== 200) throw Error("HTTP_" + status);
			const bytes = await res.body();
			if (bytes.length > 20 * 1024 * 1024) throw Error("FILE_OVER_20_MB");
			const pdf = bytes.subarray(0, 5).toString() === "%PDF-";
			const docx =
				bytes.subarray(0, 2).toString() === "PK" &&
				bytes.includes(Buffer.from("word/document.xml"));
			if (!pdf && !docx) throw Error("NO_PDF_OR_DOCX");
			const text = await extractText(
				bytes,
				pdf
					? "application/pdf"
					: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
				pdf ? "file.pdf" : "file.docx",
			);
			if (!text) throw Error("NO_TEXT_LAYER");
			return text;
		} finally {
			await res.dispose();
		}
	}
	throw Error("TOO_MANY_REDIRECTS");
}
