import { studyLinks, followStudyLink, extract, studyUrl } from "./browser.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const home = "https://sdu.itslearning.com/";
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
	const c = await b.newContext();
	const p = await c.newPage();
	const dest = home + "DashboardMenu.aspx?LocationType=Course&LocationID=123";
	assert.equal(studyUrl(dest), false);
	let mode = "redirect";
	await c.route("**/*", (r) => {
		const url = r.request().url();
		const html = (body, status = 200) =>
			r.fulfill({ contentType: "text/html", body, status });
		if (url === home) return html('<a href="/Course/123/Overview">CCC</a>');
		if (url === dest) return html("<h1>CCC</h1>");
		if (mode === "hidden")
			return html("<h1>CCC</h1><div hidden><input type=password></div>");
		if (mode === "form") return html("<input type=password>");
		if (mode === "late")
			return html(
				'<script>setTimeout(()=>document.body.innerText="CCC",1100)</script>',
			);
		if (mode === "error") return html("failed", 403);
		if (mode === "login")
			return html('<script>location.replace("/login")</script>');
		if (mode === "external")
			return html('<script>location.replace("https://example.com/")</script>');
		if (mode === "action")
			return html('<script>location.replace("/Course/Delete.aspx")</script>');
		return html('<script>location.replace("' + dest + '")</script>');
	});
	await p.goto(home);
	const [link] = await studyLinks(p);
	const diag = {};
	const target = await followStudyLink(p, link.id, diag);
	assert.ok(target, diag.reason);
	assert.equal(await extract(target), "CCC");
	await target.close();
	for (const [kind, reason] of [
		["error", "HTTP_403"],
		["login", "LOGIN"],
		["external", "EXTERNAL"],
		["action", "ACTION"],
		["stale", "STALE_LINK"],
	]) {
		mode = kind;
		assert.equal(
			await followStudyLink(p, kind === "stale" ? "invalid" : link.id, diag),
			null,
		);
		assert.equal(diag.reason, reason);
		assert.equal(c.pages().length, 1);
	}
	for (mode of ["hidden", "late"]) {
		const t = await followStudyLink(p, link.id, {});
		assert.ok(t);
		assert.equal(await extract(t), "CCC");
		await t.close();
	}
	mode = "form";
	assert.equal(await followStudyLink(p, link.id, diag), null);
	assert.equal(diag.reason, "LOGIN_FORM");
	assert.equal(diag.kept, true);
	assert.equal(await extract(c.pages()[1]), "");
	console.log(
		"redirect, hidden field, visible login, delayed content and diagnostics OK",
	);
} finally {
	await b.close();
}
