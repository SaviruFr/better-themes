import {
	act,
	cleanup,
	render,
	renderHook,
	screen,
} from "@testing-library/react";
import { type ReactNode, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ThemeProvider, type ThemeProviderProps, useTheme } from "../src";
import {
	fireStorageEvent,
	installMatchMedia,
	removeMatchMedia,
	resetDocument,
} from "./utils";

const html = () => document.documentElement;

function wrapper(props: ThemeProviderProps = {}) {
	return ({ children }: { children: ReactNode }) => (
		<ThemeProvider {...props}>{children}</ThemeProvider>
	);
}

function renderTheme(props: ThemeProviderProps = {}) {
	return renderHook(() => useTheme(), { wrapper: wrapper(props) });
}

function ThemeOutput({ setOnMount }: { setOnMount?: string }) {
	const { theme, forcedTheme, systemTheme, setTheme } = useTheme();
	useEffect(() => {
		if (setOnMount) {
			setTheme(setOnMount);
		}
	}, [setOnMount, setTheme]);
	return (
		<>
			<p data-testid="theme">{theme}</p>
			<p data-testid="forcedTheme">{forcedTheme}</p>
			<p data-testid="systemTheme">{systemTheme}</p>
		</>
	);
}

beforeEach(() => {
	resetDocument();
	localStorage.clear();
	sessionStorage.clear();
	installMatchMedia("light");
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe("defaultTheme", () => {
	test("defaults to system and applies the OS theme", () => {
		installMatchMedia("dark");
		const { result } = renderTheme();

		expect(result.current.theme).toBe("system");
		expect(result.current.systemTheme).toBe("dark");
		expect(html().className).toBe("dark");
		expect(html().style.colorScheme).toBe("dark");
	});

	test("defaults to light when enableSystem is false, even on a dark OS", () => {
		installMatchMedia("dark");
		const { result } = renderTheme({ enableSystem: false });

		expect(result.current.theme).toBe("light");
		expect(result.current.systemTheme).toBeUndefined();
		expect(result.current.themes).toEqual(["light", "dark"]);
		expect(html().className).toBe("light");
	});

	test("uses an explicit defaultTheme", () => {
		const { result } = renderTheme({ defaultTheme: "dark" });

		expect(result.current.theme).toBe("dark");
		expect(html().className).toBe("dark");
	});

	test("a stored theme wins over defaultTheme", () => {
		localStorage.setItem("theme", "dark");
		const { result } = renderTheme({ defaultTheme: "light" });

		expect(result.current.theme).toBe("dark");
		expect(html().className).toBe("dark");
	});
});

describe("provider", () => {
	test("useTheme outside a provider returns a safe no-op", () => {
		const { result } = renderHook(() => useTheme());

		expect(result.current.theme).toBeUndefined();
		expect(result.current.themes).toEqual([]);
		expect(() => result.current.setTheme("dark")).not.toThrow();
		expect(localStorage.getItem("theme")).toBeNull();
	});

	test("ignores nested ThemeProviders", () => {
		const { result } = renderHook(() => useTheme(), {
			wrapper: ({ children }) => (
				<ThemeProvider defaultTheme="dark">
					<ThemeProvider defaultTheme="light" storageKey="inner">
						{children}
					</ThemeProvider>
				</ThemeProvider>
			),
		});

		expect(result.current.theme).toBe("dark");
		expect(html().className).toBe("dark");
	});

	test("lists system in themes only when enableSystem is on", () => {
		expect(renderTheme().result.current.themes).toEqual([
			"light",
			"dark",
			"system",
		]);
		cleanup();
		expect(
			renderTheme({ themes: ["pink", "blue"], enableSystem: false }).result
				.current.themes,
		).toEqual(["pink", "blue"]);
	});
});

describe("storage", () => {
	test("does not persist the default theme on mount", () => {
		const setItem = vi.spyOn(Storage.prototype, "setItem");
		renderTheme({ defaultTheme: "dark" });

		expect(setItem).not.toHaveBeenCalled();
		expect(localStorage.getItem("theme")).toBeNull();
	});

	test("persists once when switching themes", () => {
		const setItem = vi.spyOn(Storage.prototype, "setItem");
		const { result } = renderTheme();

		act(() => result.current.setTheme("dark"));

		expect(setItem).toHaveBeenCalledTimes(1);
		expect(localStorage.getItem("theme")).toBe("dark");
	});

	test("reads and writes a custom storageKey", () => {
		localStorage.setItem("my-theme", "dark");
		render(
			<ThemeProvider storageKey="my-theme">
				<ThemeOutput setOnMount="light" />
			</ThemeProvider>,
		);

		expect(localStorage.getItem("my-theme")).toBe("light");
		expect(localStorage.getItem("theme")).toBeNull();
	});

	test('storage="sessionStorage" never touches localStorage', () => {
		sessionStorage.setItem("theme", "dark");
		const { result } = renderTheme({ storage: "sessionStorage" });

		expect(result.current.theme).toBe("dark");
		act(() => result.current.setTheme("light"));

		expect(sessionStorage.getItem("theme")).toBe("light");
		expect(localStorage.getItem("theme")).toBeNull();
	});

	test("falls back to defaultTheme when storage throws (privacy mode, sandboxed iframes)", () => {
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new DOMException("denied", "SecurityError");
		});
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new DOMException("denied", "SecurityError");
		});

		const { result } = renderTheme({ defaultTheme: "dark" });
		expect(result.current.theme).toBe("dark");

		act(() => result.current.setTheme("light"));
		expect(result.current.theme).toBe("light");
		expect(html().className).toBe("light");
	});

	describe("invalid stored values", () => {
		test("a value that is not a valid class token does not crash and uses defaultTheme", () => {
			localStorage.setItem("theme", "dark mode");

			const { result } = renderTheme({ defaultTheme: "light" });

			expect(result.current.theme).toBe("light");
			expect(html().className).toBe("light");
		});

		test("a value not listed in themes is ignored", () => {
			localStorage.setItem("theme", "attacker-class");

			const { result } = renderTheme({ defaultTheme: "dark" });

			expect(result.current.theme).toBe("dark");
			expect(html().classList.contains("attacker-class")).toBe(false);
		});

		test('"system" is rejected when enableSystem is false', () => {
			localStorage.setItem("theme", "system");

			const { result } = renderTheme({ enableSystem: false });

			expect(result.current.theme).toBe("light");
			expect(html().className).toBe("light");
		});

		test("themes that only appear as value keys are accepted", () => {
			localStorage.setItem("theme", "pink");

			const { result } = renderTheme({
				value: { light: "is-light", dark: "is-dark", pink: "is-pink" },
			});

			expect(result.current.theme).toBe("pink");
			expect(html().className).toBe("is-pink");
		});

		test("inherited object keys are not treated as value keys", () => {
			localStorage.setItem("theme", "toString");

			const { result } = renderTheme({
				value: { light: "is-light", dark: "is-dark" },
				defaultTheme: "light",
			});

			expect(result.current.theme).toBe("light");
		});

		test("custom themes listed in themes are accepted", () => {
			localStorage.setItem("theme", "pink");

			const { result } = renderTheme({ themes: ["light", "dark", "pink"] });

			expect(result.current.theme).toBe("pink");
			expect(html().className).toBe("pink");
		});
	});
});

describe("attribute", () => {
	test('uses class by default, and data-* when attribute="data-theme"', () => {
		renderTheme({ defaultTheme: "dark" });
		expect(html().className).toBe("dark");
		cleanup();
		resetDocument();

		renderTheme({ defaultTheme: "dark", attribute: "data-theme" });
		expect(html().getAttribute("data-theme")).toBe("dark");
		expect(html().className).toBe("");
	});

	test("supports class and data-* at the same time", () => {
		renderTheme({ defaultTheme: "dark", attribute: ["class", "data-mode"] });

		expect(html().className).toBe("dark");
		expect(html().getAttribute("data-mode")).toBe("dark");
	});

	test("switching removes the previous theme class but keeps unrelated classes", () => {
		html().classList.add("antialiased", "font-sans");
		const { result } = renderTheme({ defaultTheme: "light" });

		act(() => result.current.setTheme("dark"));

		expect(html().classList.contains("light")).toBe(false);
		expect(html().classList.contains("dark")).toBe(true);
		expect(html().classList.contains("antialiased")).toBe(true);
		expect(html().classList.contains("font-sans")).toBe(true);
	});
});

describe("value mapping", () => {
	test("writes the mapped value, not the theme name", () => {
		const { result } = renderTheme({
			themes: ["light", "dark", "pink"],
			value: { light: "theme-light", dark: "theme-dark", pink: "theme-pink" },
			defaultTheme: "light",
		});
		expect(html().className).toBe("theme-light");

		act(() => result.current.setTheme("pink"));

		expect(html().className).toBe("theme-pink");
		expect(localStorage.getItem("theme")).toBe("pink");
	});

	test("an unmapped theme removes the attribute instead of writing the raw name", () => {
		renderTheme({
			attribute: "data-theme",
			value: { dark: "dark-mode" },
			defaultTheme: "light",
		});

		expect(html().hasAttribute("data-theme")).toBe(false);
	});

	test("works with multiple attributes", () => {
		renderTheme({
			attribute: ["data-a", "data-b"],
			themes: ["light", "pink"],
			value: { pink: "my-pink" },
			defaultTheme: "pink",
		});

		expect(html().getAttribute("data-a")).toBe("my-pink");
		expect(html().getAttribute("data-b")).toBe("my-pink");
	});
});

describe("forcedTheme", () => {
	test("applies the forced theme to the DOM but keeps the stored theme in context", () => {
		localStorage.setItem("theme", "dark");
		const { result } = renderTheme({ forcedTheme: "light" });

		expect(result.current.theme).toBe("dark");
		expect(result.current.forcedTheme).toBe("light");
		expect(html().className).toBe("light");
	});

	test("setTheme while forced persists the choice without changing the DOM", () => {
		const { result } = renderTheme({ forcedTheme: "dark" });

		act(() => result.current.setTheme("light"));

		expect(localStorage.getItem("theme")).toBe("light");
		expect(html().className).toBe("dark");
	});

	test("removing forcedTheme restores the user's theme", () => {
		localStorage.setItem("theme", "light");
		const { rerender } = render(
			<ThemeProvider forcedTheme="dark">
				<ThemeOutput />
			</ThemeProvider>,
		);
		expect(html().className).toBe("dark");

		rerender(
			<ThemeProvider>
				<ThemeOutput />
			</ThemeProvider>,
		);
		expect(html().className).toBe("light");
	});

	test('forcedTheme="system" follows the OS', () => {
		const media = installMatchMedia("dark");
		renderTheme({ forcedTheme: "system" });
		expect(html().className).toBe("dark");

		act(() => media.setSystemTheme("light"));

		expect(html().className).toBe("light");
	});
});

describe("system theme", () => {
	test("follows OS changes while theme is system", () => {
		const media = installMatchMedia("light");
		renderTheme();
		expect(html().className).toBe("light");

		act(() => media.setSystemTheme("dark"));

		expect(html().className).toBe("dark");
		expect(html().style.colorScheme).toBe("dark");
	});

	test("ignores OS changes when the user picked a theme", () => {
		const media = installMatchMedia("light");
		const { result } = renderTheme();
		act(() => result.current.setTheme("light"));

		act(() => media.setSystemTheme("dark"));

		expect(html().className).toBe("light");
	});

	test("ignores OS changes while a theme is forced", () => {
		const media = installMatchMedia("light");
		renderTheme({ forcedTheme: "light" });

		act(() => media.setSystemTheme("dark"));

		expect(html().className).toBe("light");
	});

	test("systemTheme in context updates when the OS changes", () => {
		const media = installMatchMedia("light");
		render(
			<ThemeProvider defaultTheme="light">
				<ThemeOutput />
			</ThemeProvider>,
		);
		expect(screen.getByTestId("systemTheme").textContent).toBe("light");

		act(() => media.setSystemTheme("dark"));

		expect(screen.getByTestId("systemTheme").textContent).toBe("dark");
		expect(screen.getByTestId("theme").textContent).toBe("light");
	});

	test("unsubscribes from the media query on unmount", () => {
		const media = installMatchMedia("light");
		const { unmount } = renderTheme();
		expect(media.listenerCount()).toBe(1);

		unmount();

		expect(media.listenerCount()).toBe(0);
	});

	test("does not crash when matchMedia is unavailable (jsdom, old WebViews)", () => {
		removeMatchMedia();

		const { result } = renderTheme();

		expect(result.current.theme).toBe("system");
		expect(result.current.systemTheme).toBe("light");
		expect(html().className).toBe("light");
	});
});

describe("color-scheme", () => {
	test("is not set when enableColorScheme is false", () => {
		renderTheme({ enableColorScheme: false, defaultTheme: "dark" });

		expect(html().style.colorScheme).toBe("");
	});

	test("matches light and dark", () => {
		const { result } = renderTheme({ defaultTheme: "light" });
		expect(html().style.colorScheme).toBe("light");

		act(() => result.current.setTheme("dark"));
		expect(html().style.colorScheme).toBe("dark");
	});

	test("custom themes fall back to defaultTheme's scheme, or none", () => {
		const { result } = renderTheme({
			themes: ["light", "dark", "pink"],
			defaultTheme: "dark",
		});
		act(() => result.current.setTheme("pink"));
		expect(html().style.colorScheme).toBe("dark");

		cleanup();
		const second = renderTheme({
			themes: ["light", "dark", "pink"],
			defaultTheme: "system",
		});
		act(() => second.result.current.setTheme("pink"));
		expect(html().style.colorScheme).toBe("");
	});
});

describe("setTheme", () => {
	test("accepts a value", () => {
		const { result } = renderTheme({ defaultTheme: "light" });

		act(() => result.current.setTheme("dark"));

		expect(result.current.theme).toBe("dark");
		expect(html().className).toBe("dark");
	});

	test("accepts an updater function", () => {
		const { result } = renderTheme({ defaultTheme: "light" });
		const toggle = vi.fn((t: string) => (t === "light" ? "dark" : "light"));

		act(() => result.current.setTheme(toggle));
		expect(toggle).toHaveBeenLastCalledWith("light");
		expect(result.current.theme).toBe("dark");

		act(() => result.current.setTheme(toggle));
		expect(toggle).toHaveBeenLastCalledWith("dark");
		expect(result.current.theme).toBe("light");
	});

	test("consecutive updaters in one batch each see the latest value", () => {
		const { result } = renderTheme({ defaultTheme: "light" });
		const seen: string[] = [];

		act(() => {
			result.current.setTheme((t) => {
				seen.push(t);
				return t === "light" ? "dark" : "light";
			});
			result.current.setTheme((t) => {
				seen.push(t);
				return t === "light" ? "dark" : "light";
			});
		});

		expect(seen).toEqual(["light", "dark"]);
		expect(result.current.theme).toBe("light");
		expect(localStorage.getItem("theme")).toBe("light");
	});

	test("keeps the same identity across theme changes", () => {
		const { result } = renderTheme({ defaultTheme: "light" });
		const first = result.current.setTheme;

		act(() => result.current.setTheme("dark"));

		expect(result.current.setTheme).toBe(first);
	});
});

describe("disableTransitionOnChange", () => {
	const disablingStyles = () =>
		[...document.head.querySelectorAll("style")].filter((s) =>
			s.textContent?.includes("transition:none!important"),
		);

	test("blocks transitions during the switch, then removes the style", () => {
		vi.useFakeTimers();
		const { result } = renderTheme({ disableTransitionOnChange: true });
		act(() => vi.runAllTimers());
		expect(disablingStyles()).toHaveLength(0);

		act(() => result.current.setTheme("dark"));
		expect(disablingStyles()).toHaveLength(1);

		act(() => vi.runAllTimers());
		expect(disablingStyles()).toHaveLength(0);
	});

	test("the injected style carries the CSP nonce", () => {
		vi.useFakeTimers();
		const { result } = renderTheme({
			disableTransitionOnChange: true,
			nonce: "abc123",
		});
		act(() => vi.runAllTimers());

		act(() => result.current.setTheme("dark"));

		const [style] = disablingStyles();
		expect(style?.nonce).toBe("abc123");
	});
});

describe("storage events (other tabs)", () => {
	test("applies a theme changed in another tab", () => {
		const { result } = renderTheme({ defaultTheme: "light" });

		act(() => fireStorageEvent("theme", "dark"));

		expect(result.current.theme).toBe("dark");
		expect(html().className).toBe("dark");
	});

	test("ignores other keys and the other storage area", () => {
		const { result } = renderTheme({ defaultTheme: "light" });

		act(() => fireStorageEvent("unrelated", "dark"));
		act(() => fireStorageEvent("theme", "dark", sessionStorage));

		expect(result.current.theme).toBe("light");
	});

	test("does not write back to storage when reacting to another tab", () => {
		const { result } = renderTheme({ defaultTheme: "light" });
		const setItem = vi.spyOn(Storage.prototype, "setItem");

		act(() => fireStorageEvent("theme", "dark"));

		expect(result.current.theme).toBe("dark");
		expect(setItem).not.toHaveBeenCalled();
	});

	test("a cleared key falls back to defaultTheme and stays cleared", () => {
		localStorage.setItem("theme", "dark");
		const { result } = renderTheme();

		localStorage.removeItem("theme");
		act(() => fireStorageEvent("theme", null));

		expect(result.current.theme).toBe("system");
		expect(localStorage.getItem("theme")).toBeNull();
	});

	test("localStorage.clear() in another tab falls back to defaultTheme", () => {
		localStorage.setItem("theme", "dark");
		const { result } = renderTheme({ defaultTheme: "light" });

		localStorage.clear();
		act(() => fireStorageEvent(null, null));

		expect(result.current.theme).toBe("light");
		expect(html().className).toBe("light");
	});

	test("unrelated events don't touch storage, which may throw when blocked", () => {
		renderTheme();
		const errors: unknown[] = [];
		const onError = (e: ErrorEvent) => errors.push(e.error);
		window.addEventListener("error", onError);
		const original = Object.getOwnPropertyDescriptor(window, "localStorage");
		Object.defineProperty(window, "localStorage", {
			configurable: true,
			get() {
				throw new DOMException("denied", "SecurityError");
			},
		});

		try {
			act(() => fireStorageEvent("unrelated", "x", sessionStorage));
		} finally {
			if (original) {
				Object.defineProperty(window, "localStorage", original);
			}
			window.removeEventListener("error", onError);
		}

		expect(errors).toEqual([]);
	});

	test("does not resubscribe when themes is an inline array", () => {
		const add = vi.spyOn(window, "addEventListener");
		const { rerender } = render(
			<ThemeProvider themes={["light", "dark"]}>
				<ThemeOutput />
			</ThemeProvider>,
		);
		rerender(
			<ThemeProvider themes={["light", "dark"]}>
				<ThemeOutput />
			</ThemeProvider>,
		);

		expect(add.mock.calls.filter(([type]) => type === "storage")).toHaveLength(
			1,
		);
	});

	test("ignores invalid values written by another tab", () => {
		const { result } = renderTheme({ defaultTheme: "light" });

		act(() => fireStorageEvent("theme", "not a theme"));

		expect(result.current.theme).toBe("light");
		expect(html().className).toBe("light");
	});
});
