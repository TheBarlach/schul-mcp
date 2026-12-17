import { test, expect } from "bun:test";
import { fileURL, resourcePage, fileText } from "./resources.mjs";
const base = "https://sdu.itslearning.com/";
test("listed course viewer and assignment links", () => {
	expect(
		resourcePage(
			base +
				"LearningToolElement/ViewLearningToolElement.aspx?ElementID=123&LocationType=Course",
		),
	).toBe(true);
	expect(resourcePage(base + "Assignment/View.aspx?AssignmentID=21")).toBe(
		true,
	);
	for (const path of [
		"Assignment/Submit.aspx",
		"Assignment/View.aspx?Action=Submit",
		"Course/Delete.aspx",
		"login",
	])
		expect(resourcePage(base + path)).toBe(false);
});
test("stop external redirects before fetching them", async () => {
	expect(
		fileURL(
			"https://resource.itslearning.com/Proxy/DownloadRedirect.ashx?LearningObjectId=123",
		),
	).toBe(true);
	expect(fileURL("https://example.com/file.pdf")).toBe(false);
	let count = 0;
	const request = {
		get: async () => {
			count++;
			return {
				status: () => 302,
				headers: () => ({ location: "https://example.com/file.pdf" }),
				dispose: async () => {},
			};
		},
	};
	await expect(fileText(request, base + "a.pdf")).rejects.toThrow(
		"UNSUPPORTED_FILE_HOST_OR_PATH",
	);
	expect(count).toBe(1);
});
import { viewerTarget, routeShape } from "./resources.mjs";
test("viewer wrapper and navigation hints", () => {
	const path =
		"LearningToolElement/ViewLearningToolElement.aspx?LearningToolElementId=478&FromFolder=true";
	expect(viewerTarget(base + path + "&ReturnUrl=%2FCourse%2F123")).toBe(
		base + path,
	);
	expect(
		viewerTarget(base + "main.aspx?TextURL=" + encodeURIComponent("/" + path)),
	).toBe(base + path);
	expect(
		viewerTarget(base + "main.aspx?TextURL=https://example.com/" + path),
	).toBeUndefined();
	expect(viewerTarget(base + path + "&action=submit")).toBeUndefined();
	expect(viewerTarget(base + "Assignment/Submit.aspx?id=1")).toBeUndefined();
	expect(
		viewerTarget(base + "Assignment/View.aspx?mode=submit"),
	).toBeUndefined();
	expect(
		routeShape(base + "Course/123/unknown.aspx?x=private&token=secret#raw"),
	).toEqual({
		path: "/Course/:masked/unknown.aspx",
		keys: ["x", ":masked"],
		fragment: true,
	});
});
test("ContentArea TextURL accepts only validated nested SDU viewers", () => {
	const wrap =
		base +
		"ContentArea/ContentArea.aspx?LocationID=123&LocationType=1&TextURL=";
	expect(
		viewerTarget(
			wrap +
				"%2fLearningToolElement%2fViewLearningToolElement.aspx%3fLearningToolElementId%3d456",
		),
	).toBe(
		base +
			"LearningToolElement/ViewLearningToolElement.aspx?LearningToolElementId=456",
	);
	expect(
		viewerTarget(
			wrap + encodeURIComponent("/Assignment/View.aspx?AssignmentID=21"),
		),
	).toBe(base + "Assignment/View.aspx?AssignmentID=21");
	for (const url of [
		"//example.com/Assignment/View.aspx",
		"/Assignment/Submit.aspx",
		"/Assignment/View.aspx?Action=Submit",
		"javascript:alert(1)",
		"/login",
	])
		expect(viewerTarget(wrap + encodeURIComponent(url))).toBeUndefined();
	expect(
		viewerTarget(
			wrap + "/Assignment/View.aspx&TextURL=/Assignment/Submit.aspx",
		),
	).toBeUndefined();
});
