import type { Attribute, ValueObject } from "./types";

export const script = (
	attribute: Attribute | Attribute[],
	storageConfig: "localStorage" | "sessionStorage",
	storageKey: string,
	defaultTheme: string,
	forcedTheme: string | undefined,
	themes: string[],
	value: ValueObject | undefined,
	enableSystem: boolean,
	enableColorScheme: boolean,
) => {
	const el = document.documentElement;
	const systemThemes = ["light", "dark"];
	const attributes = Array.isArray(attribute) ? attribute : [attribute];
	const attrValues = value ? Object.values(value) : themes;

	function applyClassAttr(name: string | undefined) {
		el.classList.remove(...attrValues);
		if (name) {
			el.classList.add(name);
		}
	}

	function applyDataAttr(attr: string, name: string | undefined) {
		if (name) {
			el.setAttribute(attr, name);
		} else {
			el.removeAttribute(attr);
		}
	}

	function updateDOM(theme: string) {
		const name = value ? value[theme] : theme;

		for (const attr of attributes) {
			if (attr === "class") {
				applyClassAttr(name);
			} else if (attr.startsWith("data-")) {
				applyDataAttr(attr, name);
			}
		}

		setColorScheme(theme);
	}

	function setColorScheme(theme: string) {
		if (!enableColorScheme) {
			return;
		}

		const fallback = systemThemes.includes(defaultTheme) ? defaultTheme : null;
		const colorScheme = systemThemes.includes(theme) ? theme : fallback;
		el.style.colorScheme = colorScheme || "";
	}

	function resolveSystemTheme() {
		return typeof window.matchMedia === "function" &&
			window.matchMedia("(prefers-color-scheme: dark)").matches
			? "dark"
			: "light";
	}

	function getStoredTheme() {
		let stored: string | null = null;
		try {
			stored =
				window[
					storageConfig === "sessionStorage" ? "sessionStorage" : "localStorage"
				].getItem(storageKey);
		} catch {}
		// Storage is user-writable, so only trust known theme names
		return stored &&
			(themes.includes(stored) ||
				(value && Object.keys(value).includes(stored)) ||
				(enableSystem && stored === "system"))
			? stored
			: null;
	}

	if (forcedTheme) {
		const resolvedForcedTheme =
			forcedTheme === "system" && enableSystem
				? resolveSystemTheme()
				: forcedTheme;
		updateDOM(resolvedForcedTheme);
	} else {
		const themeName = getStoredTheme() || defaultTheme;
		const isSystem = enableSystem && themeName === "system";
		const theme = isSystem ? resolveSystemTheme() : themeName;
		updateDOM(theme);
	}
};
