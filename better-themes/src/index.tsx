"use client";

import {
	createContext,
	memo,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { script } from "./script";
import { createStorageAdapter, type StorageInterface } from "./storage";
import type { ThemeProviderProps, UseThemeProps } from "./types";

const colorSchemes = ["light", "dark"];
const MEDIA = "(prefers-color-scheme: dark)";
const isServer = typeof window === "undefined";
export const ThemeContext = createContext<UseThemeProps | undefined>(undefined);
const defaultContext: UseThemeProps = {
	setTheme: () => {
		/* no-op */
	},
	themes: [],
};

export const useTheme = () => useContext(ThemeContext) ?? defaultContext;

export const ThemeProvider = (props: ThemeProviderProps): ReactNode => {
	const context = useContext(ThemeContext);

	if (context) {
		return props.children;
	}
	return <Theme {...props} />;
};

const defaultThemes = ["light", "dark"];

const Theme = ({
	forcedTheme,
	disableTransitionOnChange = false,
	enableSystem = true,
	enableColorScheme = true,
	storage = "localStorage",
	storageKey = "theme",
	themes = defaultThemes,
	defaultTheme = enableSystem ? "system" : "light",
	attribute = "class",
	value,
	children,
	nonce,
}: ThemeProviderProps) => {
	const storageAdapter = useMemo(
		() => createStorageAdapter(storage),
		[storage],
	);

	const isKnownTheme = (name: string) =>
		themes.includes(name) ||
		(!!value && Object.keys(value).includes(name)) ||
		(enableSystem && name === "system");
	const isKnownThemeRef = useRef(isKnownTheme);
	useEffect(() => {
		isKnownThemeRef.current = isKnownTheme;
	});

	const [theme, setThemeState] = useState(() =>
		getTheme(storageKey, defaultTheme, storageAdapter, isKnownTheme),
	);
	const [systemTheme, setSystemTheme] = useState(() => getSystemTheme());
	// Lets setTheme stay stable and chain updaters within one batch
	const themeRef = useRef(theme);

	const commitTheme = useCallback((next: string) => {
		themeRef.current = next;
		setThemeState(next);
	}, []);

	const applyClassAttribute = useCallback(
		(name: string | undefined, attrValues: string[]) => {
			const d = document.documentElement;
			d.classList.remove(...attrValues);
			if (name) {
				d.classList.add(name);
			}
		},
		[],
	);

	const applyDataAttribute = useCallback(
		(attr: string, name: string | undefined) => {
			const d = document.documentElement;
			if (name) {
				d.setAttribute(attr, name);
			} else {
				d.removeAttribute(attr);
			}
		},
		[],
	);

	const applyAttributesToDOM = useCallback(
		(resolved: string) => {
			const attributeList = Array.isArray(attribute) ? attribute : [attribute];
			const attrValues = value ? Object.values(value) : themes;
			const name = value ? value[resolved] : resolved;

			for (const attr of attributeList) {
				if (attr === "class") {
					applyClassAttribute(name, attrValues);
				} else if (attr.startsWith("data-")) {
					applyDataAttribute(attr, name);
				}
			}
		},
		[attribute, themes, value, applyClassAttribute, applyDataAttribute],
	);

	const applyColorScheme = useCallback(
		(resolved: string) => {
			if (!enableColorScheme) {
				return;
			}
			const fallback = colorSchemes.includes(defaultTheme)
				? defaultTheme
				: null;
			const colorScheme = colorSchemes.includes(resolved) ? resolved : fallback;
			document.documentElement.style.colorScheme = colorScheme || "";
		},
		[enableColorScheme, defaultTheme],
	);

	const applyTheme = useCallback(
		(nextTheme: string | undefined) => {
			if (!nextTheme) {
				return;
			}

			const resolved =
				nextTheme === "system" && enableSystem ? getSystemTheme() : nextTheme;

			const enable = disableTransitionOnChange ? disableAnimation(nonce) : null;

			applyAttributesToDOM(resolved);
			applyColorScheme(resolved);

			enable?.();
		},
		[
			enableSystem,
			disableTransitionOnChange,
			nonce,
			applyAttributesToDOM,
			applyColorScheme,
		],
	);

	const setTheme = useCallback(
		(newValue: React.SetStateAction<string>) => {
			const newTheme =
				typeof newValue === "function"
					? newValue(themeRef.current ?? "")
					: newValue;
			commitTheme(newTheme);
			storageAdapter.setItem(storageKey, newTheme);
		},
		[commitTheme, storageKey, storageAdapter],
	);

	const handleMediaQuery = useCallback(
		(event: MediaQueryListEvent | MediaQueryList) => {
			if (!enableSystem) {
				return;
			}
			setSystemTheme(getSystemTheme(event));
			if ((forcedTheme ?? theme) === "system") {
				applyTheme("system");
			}
		},
		[applyTheme, enableSystem, forcedTheme, theme],
	);

	useEffect(() => {
		if (isServer || !window.matchMedia) {
			return;
		}

		const media = window.matchMedia(MEDIA);
		handleMediaQuery(media);

		// Safari < 14 only has addListener
		if (media.addEventListener) {
			media.addEventListener("change", handleMediaQuery);
			return () => media.removeEventListener("change", handleMediaQuery);
		}
		media.addListener(handleMediaQuery);
		return () => media.removeListener(handleMediaQuery);
	}, [handleMediaQuery]);

	useEffect(() => {
		if (isServer) {
			return;
		}

		const handleStorage = (e: StorageEvent) => {
			// key is null when the other tab called storage.clear()
			if (e.key !== null && e.key !== storageKey) {
				return;
			}
			const area = storage === "sessionStorage" ? sessionStorage : localStorage;
			if (e.storageArea !== area) {
				return;
			}
			if (e.newValue && !isKnownThemeRef.current(e.newValue)) {
				return;
			}
			// The other tab already wrote storage; writing again would recreate a cleared key
			commitTheme(e.newValue || defaultTheme);
		};

		window.addEventListener("storage", handleStorage);
		return () => window.removeEventListener("storage", handleStorage);
	}, [commitTheme, defaultTheme, storage, storageKey]);

	useEffect(() => {
		applyTheme(forcedTheme ?? theme);
	}, [applyTheme, forcedTheme, theme]);

	const providerValue = useMemo(
		() => ({
			theme,
			setTheme,
			forcedTheme,
			themes: enableSystem ? [...themes, "system"] : themes,
			systemTheme: enableSystem ? systemTheme : undefined,
		}),
		[theme, forcedTheme, enableSystem, themes, setTheme, systemTheme],
	);

	return (
		<ThemeContext.Provider value={providerValue}>
			<ThemeScript
				{...{
					forcedTheme,
					storage,
					storageKey,
					attribute,
					enableSystem,
					enableColorScheme,
					defaultTheme,
					value,
					themes,
					nonce,
				}}
			/>
			{children}
		</ThemeContext.Provider>
	);
};

const ThemeScript = memo(
	({
		forcedTheme,
		storage = "localStorage",
		storageKey,
		attribute,
		enableSystem,
		enableColorScheme,
		defaultTheme,
		value,
		themes,
		nonce,
	}: Omit<ThemeProviderProps, "children"> & { defaultTheme: string }) => {
		if (!isServer) {
			return null;
		}

		const scriptArgs = JSON.stringify([
			attribute,
			storage,
			storageKey,
			defaultTheme,
			forcedTheme,
			themes,
			value,
			enableSystem,
			enableColorScheme,
		])
			.slice(1, -1)
			// Props can come from user input; stop "</script>" closing the tag
			.replace(/</g, "\\u003c");

		return (
			<script
				// biome-ignore lint/security/noDangerouslySetInnerHtml: Needed to inject script before hydration
				dangerouslySetInnerHTML={{
					__html: `(${script.toString()})(${scriptArgs})`,
				}}
				nonce={nonce}
				suppressHydrationWarning
			/>
		);
	},
);

const getTheme = (
	key: string,
	fallback: string,
	storageAdapter: StorageInterface,
	isKnownTheme: (name: string) => boolean,
) => {
	if (isServer) {
		return fallback;
	}
	const stored = storageAdapter.getItem(key);
	return stored && isKnownTheme(stored) ? stored : fallback;
};

const disableAnimation = (nonce?: string) => {
	const css = document.createElement("style");
	if (nonce) {
		css.setAttribute("nonce", nonce);
	}
	css.appendChild(
		document.createTextNode(
			"*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}",
		),
	);
	document.head.appendChild(css);

	return () => {
		window.getComputedStyle(document.body);

		setTimeout(() => {
			document.head.removeChild(css);
		}, 1);
	};
};

const getSystemTheme = (
	e?: MediaQueryList | MediaQueryListEvent,
): "dark" | "light" => {
	if (isServer || (!e && !window.matchMedia)) {
		return "light";
	}
	return (e ?? window.matchMedia(MEDIA)).matches ? "dark" : "light";
};

export type { StorageInterface } from "./storage";
export type { Attribute, ThemeProviderProps, UseThemeProps } from "./types";
