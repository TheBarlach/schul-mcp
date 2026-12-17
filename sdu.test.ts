import { test, expect } from "bun:test";
import { flow } from "./sdu";
import { createHash } from "node:crypto";
test("PKCE and single-use state", () => {
	const f = flow("https://sdu.itslearning.com/test", "mock");
	const p = f.url.searchParams;
	const request = (state: string) =>
		new Request(p.get("redirect_uri") + "?code=x&state=" + state);
	expect(f.accept(request("bad"))).toBeUndefined();
	const req = request(p.get("state")!);
	const body = f.accept(req)!;
	expect(
		createHash("sha256").update(body.get("code_verifier")!).digest("base64url"),
	).toBe(p.get("code_challenge")!);
	expect(f.accept(req)).toBeUndefined();
});
test("reject other domains", () =>
	expect(() => flow("https://example.com", "mock")).toThrow());
