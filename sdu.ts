import { createHash, randomBytes } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { DEFAULT_CLIENT_ID } from "./packages/itslearning-mcp/src/config";
const baseUrl = "https://sdu.itslearning.com";
const redirect_uri = "http://127.0.0.1:53682/callback";
const root = join(process.env.LOCALAPPDATA || homedir(), ".itslearning-sdu");
const settings = join(root, "client.json");
export function flow(endpoint: string, client_id: string, scope = "") {
	const url = new URL(endpoint);
	if (
		url.origin !== baseUrl ||
		url.username ||
		url.password ||
		!client_id.trim() ||
		client_id.toLowerCase().trim() === DEFAULT_CLIENT_ID
	)
		throw Error(
			"Brug en registreret itslearning-klient og en godkendelsesadresse på sdu.itslearning.com.",
		);
	const random = () => randomBytes(32).toString("base64url");
	const state = random(),
		code_verifier = random();
	const code_challenge = createHash("sha256")
		.update(code_verifier)
		.digest("base64url");
	url.search = new URLSearchParams({
		client_id,
		redirect_uri,
		response_type: "code",
		state,
		code_challenge,
		code_challenge_method: "S256",
		...(scope ? { scope } : {}),
	}).toString();
	let used = false;
	return {
		url,
		accept(req: Request) {
			const cb = new URL(req.url);
			if (
				used ||
				req.method !== "GET" ||
				cb.origin + cb.pathname !== redirect_uri ||
				cb.searchParams.get("state") !== state
			)
				return;
			used = true;
			const code = cb.searchParams.get("code");
			if (!code || cb.searchParams.has("error")) return null;
			return new URLSearchParams({
				grant_type: "authorization_code",
				client_id,
				redirect_uri,
				code,
				code_verifier,
			});
		},
	};
}
async function main() {
	await mkdir(root, { recursive: true, mode: 0o700 });
	if (Bun.argv[2] === "configure") {
		const client_id = prompt("Registreret itslearning client ID")?.trim() || "";
		const endpoint = prompt("Godkendelses-URL fra itslearning")?.trim() || "";
		const scope = prompt("Godkendte scopes (Enter for standard)")?.trim() || "";
		flow(endpoint, client_id, scope);
		await writeFile(settings, JSON.stringify({ client_id, endpoint, scope }), {
			mode: 0o600,
		});
		return;
	}
	if (!(await Bun.file(settings).exists()))
		throw Error("Kør bun sdu.ts configure først.");
	const { client_id, endpoint, scope } = await Bun.file(settings).json();
	const auth = flow(endpoint, client_id, scope);
	const username = "sdu-" + client_id;
	const dir = join(root, createHash("sha256").update(client_id).digest("hex"));
	const file = join(dir, "state.json");
	if (Bun.argv[2] !== "login") {
		if (!(await Bun.file(file).exists()))
			throw Error("Kør bun sdu.ts login først.");
		const { loadConfig } = await import(
			"./packages/itslearning-mcp/src/config"
		);
		const { createApp } = await import("./packages/itslearning-mcp/src/app");
		const { StdioServerTransport } = await import(
			"@modelcontextprotocol/sdk/server/stdio.js"
		);
		const cfg = loadConfig({
			ITSL_BASE_URL: baseUrl,
			ITSL_USERNAME: username,
			ITSL_PASSWORD: "schema-only",
			ITSL_CLIENT_ID: client_id,
			DATA_DIR: dir,
			MCP_TRANSPORT: "stdio",
		});
		// Upstream strips empty env values. Disable password fallback before creating the app.
		const { server, ctx } = createApp({ ...cfg, password: "" });
		ctx.ensureReady().catch(() => {});
		await server.connect(new StdioServerTransport());
		return;
	}
	const done = Promise.withResolvers<boolean>();
	const server = Bun.serve({
		hostname: "127.0.0.1",
		port: 53682,
		async fetch(req) {
			const reply = (msg: string, status = 200) =>
				new Response(msg, {
					status,
					headers: {
						"Cache-Control": "no-store",
						"Referrer-Policy": "no-referrer",
						"Content-Type": "text/plain; charset=utf-8",
					},
				});
			if (req.headers.get("host") !== "127.0.0.1:53682")
				return reply("Invalid host", 400);
			const body = auth.accept(req);
			if (body === undefined) return reply("Invalid callback", 400);
			try {
				if (!body) throw Error();
				const res = await fetch(baseUrl + "/restapi/oauth2/token", {
					method: "POST",
					body,
					redirect: "error",
					signal: AbortSignal.timeout(20000),
				});
				if (!res.ok) throw Error();
				const data = (await res.json()) as {
					refresh_token?: string;
					access_token?: string;
				};
				if (!data.access_token || !data.refresh_token) throw Error();
				await mkdir(dir, { recursive: true, mode: 0o700 });
				await writeFile(
					file + ".new",
					JSON.stringify({
						username,
						baseUrl,
						refreshToken: data.refresh_token,
						updatedAt: new Date().toISOString(),
					}),
					{ mode: 0o600 },
				);
				await rename(file + ".new", file);
				done.resolve(true);
				return reply("Adgang gemt. Luk fanen og start MCP i VS Code.");
			} catch {
				done.resolve(false);
				return reply("Adgang afvist eller refresh token mangler.", 400);
			}
		},
	});
	const timer = setTimeout(() => done.resolve(false), 300000);
	try {
		const cmd =
			process.platform === "win32"
				? ["rundll32.exe", "url.dll,FileProtocolHandler"]
				: [process.platform === "darwin" ? "open" : "xdg-open"];
		Bun.spawn([...cmd, auth.url.href]);
		if (!(await done.promise)) throw Error("Login mislykkedes eller udløb.");
		console.log("Adgang gemt.");
	} finally {
		clearTimeout(timer);
		await server.stop();
	}
}
if (import.meta.main)
	main().catch((e) => {
		console.error(e.message);
		process.exitCode = 1;
	});
