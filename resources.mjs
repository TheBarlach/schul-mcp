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
export function resourcePage(raw) {
	const u = safeURL(raw);
	if (!u || u.origin !== sdu || u.hash) return false;
	if (
		!/^\/(?:LearningToolElement\/ViewLearningToolElement|CustomActivity\/CustomActivityOverview|File\/View|Assignment\/(?:ViewAssignment|Assignment|View|AssignmentOverview)|Course\/ViewCourseElement|ContentArea\/ContentArea|Resource\/View|Reports?\/(?:Overview|CourseReport)|Folder\/ViewFolder)\.aspx$/i.test(
			u.pathname,
		)
	)
		return false;
	for (const [k, v] of u.searchParams) {
		if (
			/^(?:locationtype|type)$/i.test(k) &&
			/^(course|folder|element|file|assignment)$/i.test(v)
		)
			continue;
		if (
			/^(?:isfolder|isplanner|inframe|showtitle|isembedded|ispreview)$/i.test(
				k,
			) &&
			/^(true|false|1|0)$/i.test(v)
		)
			continue;
		if (
			!/^(?:[a-z]{0,40}id|version|page|locationtype|type|elementtype)$/i.test(
				k,
			) ||
			!/^\d{1,15}$/.test(v)
		)
			return false;
	}
	return true;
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
		for (const [label, href, tag, form] of rows) {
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
