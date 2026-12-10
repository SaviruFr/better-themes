// @vitest-environment node

import { JSDOM } from "jsdom";
import { renderToString } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ThemeProvider, type ThemeProviderProps } from "../src";

interface PageOptions {
	local?: Record<string, string>;
	session?: Record<string, string>;
	system?: "light" | "dark";
	blockStorage?: boolean;
}

// Server-render the provider, then load the HTML in a browser-like page so the
// inline script runs before hydration, like on a real first paint.
function loadPage(props: ThemeProviderProps, options: PageOptions = {}) {
	const markup = renderToString(<ThemeProvider {...props} />);
	const errors: unknown[] = [];

	const dom = new JSDOM(
		`<!doctype html><html><head></head><body>${markup}</body></html>`,
		{
			url: "http://localhost:3000/",
			runScripts: "dangerously",
			beforeParse(window) {
				for (const [k, v] of Object.entries(options.local ?? {})) {
					window.localStorage.setItem(k, v);
				}
				for (const [k, v] of Object.entries(options.session ?? {})) {
					window.sessionStorage.setItem(k, v);
				}
				const dark = options.system === "dark";
				window.matchMedia = ((query: string) => ({
					matches: query.includes("dark") ? dark : !dark,
				})) as unknown as typeof window.matchMedia;
				if (options.blockStorage) {
					Object.defineProperty(window, "localStorage", {
						get() {
							throw new window.DOMException("denied", "SecurityError");
						},
					});
				}
				window.addEventListener("error", (e) => errors.push(e.error));
			},
		},
	);

	const { window } = dom;
	return {
		markup,
		window,
		html: window.document.documentElement,
		errors,
		scripts: window.document.querySelectorAll("script"),
	};
}

describe("server output", () => {
	test("renders exactly one inline script, with the nonce", () => {
		const { markup, scripts } = loadPage({ nonce: "r4nd0m" });

		expect(scripts).toHaveLength(1);
		expect(markup).toContain('nonce="r4nd0m"');
	});
});

describe("inline script (first paint)", () => {
	test("applies the stored theme", () => {
		const { html, errors } = loadPage({}, { local: { theme: "dark" } });

		expect(errors).toEqual([]);
		expect(html.className).toBe("dark");
		expect(html.style.colorScheme).toBe("dark");
	});

	test("resolves system from prefers-color-scheme", () => {
		expect(loadPage({}, { system: "dark" }).html.className).toBe("dark");
		expect(loadPage({}, { system: "light" }).html.className).toBe("light");
	});

	test("uses defaultTheme when nothing is stored", () => {
		const { html } = loadPage({ defaultTheme: "dark" }, { system: "light" });

		expect(html.className).toBe("dark");
	});

	test("forcedTheme wins over the stored theme", () => {
		const { html } = loadPage(
			{ forcedTheme: "light" },
			{ local: { theme: "dark" } },
		);

		expect(html.className).toBe("light");
	});

	test("reads sessionStorage when configured", () => {
		const { html } = loadPage(
			{ storage: "sessionStorage" },
			{ local: { theme: "light" }, session: { theme: "dark" } },
		);

		expect(html.className).toBe("dark");
	});

	test("writes mapped values to every configured attribute", () => {
		const { html } = loadPage(
			{
				attribute: ["class", "data-theme"],
				value: { light: "is-light", dark: "is-dark" },
			},
			{ local: { theme: "dark" } },
		);

		expect(html.className).toBe("is-dark");
		expect(html.getAttribute("data-theme")).toBe("is-dark");
	});

	test("custom themes get defaultTheme's color-scheme", () => {
		const props: ThemeProviderProps = {
			attribute: "data-theme",
			themes: ["light", "dark", "pink"],
			defaultTheme: "dark",
		};
		const { html } = loadPage(props, { local: { theme: "pink" } });

		expect(html.getAttribute("data-theme")).toBe("pink");
		expect(html.style.colorScheme).toBe("dark");
	});

	test("accepts themes that only appear as value keys", () => {
		const { html } = loadPage(
			{ value: { light: "is-light", dark: "is-dark", pink: "is-pink" } },
			{ local: { theme: "pink" } },
		);

		expect(html.className).toBe("is-pink");
	});

	test("inherited object keys are not treated as value keys", () => {
		const { html, errors } = loadPage(
			{ value: { light: "is-light", dark: "is-dark" }, defaultTheme: "dark" },
			{ local: { theme: "constructor" } },
		);

		expect(errors).toEqual([]);
		expect(html.className).toBe("is-dark");
	});

	test("an unsupported storage value falls back to localStorage, like the provider", () => {
		const { html } = loadPage(
			{ storage: "cookie" } as unknown as ThemeProviderProps,
			{ local: { theme: "dark" } },
		);

		expect(html.className).toBe("dark");
	});

	test("falls back to defaultTheme when storage is blocked", () => {
		const { html, errors } = loadPage(
			{ defaultTheme: "dark" },
			{ blockStorage: true },
		);

		expect(errors).toEqual([]);
		expect(html.className).toBe("dark");
	});

	test("ignores a stored value that is not a valid class token", () => {
		const { html, errors } = loadPage(
			{ defaultTheme: "light" },
			{ local: { theme: "dark mode" } },
		);

		expect(errors).toEqual([]);
		expect(html.className).toBe("light");
	});

	test("ignores a stored value that is not in themes", () => {
		const { html } = loadPage(
			{ defaultTheme: "light" },
			{ local: { theme: "attacker-class" } },
		);

		expect(html.className).toBe("light");
	});
});

describe("script injection", () => {
	const payload = "</script><script>window.__pwned=true</script>";

	test.each([
		["forcedTheme", { forcedTheme: payload }],
		["defaultTheme", { defaultTheme: payload }],
		["storageKey", { storageKey: payload }],
		["themes", { themes: ["light", payload] }],
		["value", { value: { light: payload } }],
	] as const)("%s cannot break out of the script tag", (_, props) => {
		const { window, scripts, errors } = loadPage(props as ThemeProviderProps);

		expect((window as unknown as { __pwned?: boolean }).__pwned).toBe(
			undefined,
		);
		expect(scripts).toHaveLength(1);
		expect(errors.filter((e) => e instanceof window.SyntaxError)).toEqual([]);
	});

	test("escaped values still round-trip intact", () => {
		const key = "a</script>b";
		const { html } = loadPage(
			{ storageKey: key },
			{ local: { [key]: "dark" } },
		);

		expect(html.className).toBe("dark");
	});
});
