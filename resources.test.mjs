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
