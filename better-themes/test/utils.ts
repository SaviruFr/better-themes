type Listener = (event: MediaQueryListEvent) => void;

export function installMatchMedia(initial: "light" | "dark") {
	let dark = initial === "dark";
	const listeners = new Set<Listener>();

	const createList = (query: string) => {
		const list = {
			media: query,
			get matches() {
				return query.includes("dark") ? dark : !dark;
			},
			onchange: null,
			addListener: (fn: Listener) => listeners.add(fn),
			removeListener: (fn: Listener) => listeners.delete(fn),
			addEventListener: (_type: "change", fn: Listener) => listeners.add(fn),
			removeEventListener: (_type: "change", fn: Listener) =>
				listeners.delete(fn),
			dispatchEvent: () => true,
		};
		return list as unknown as MediaQueryList;
	};

	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		writable: true,
		value: createList,
	});

	return {
		listenerCount: () => listeners.size,
		setSystemTheme(next: "light" | "dark") {
			dark = next === "dark";
			const event = {
				matches: dark,
				media: "(prefers-color-scheme: dark)",
			} as MediaQueryListEvent;
			for (const fn of [...listeners]) {
				fn(event);
			}
		},
	};
}

export function removeMatchMedia() {
	Reflect.deleteProperty(window, "matchMedia");
}

// Browsers only fire "storage" in *other* tabs, so tests dispatch it by hand.
export function fireStorageEvent(
	key: string | null,
	newValue: string | null,
	storageArea: Storage = localStorage,
) {
	window.dispatchEvent(
		new StorageEvent("storage", { key, newValue, storageArea }),
	);
}

export function resetDocument() {
	const html = document.documentElement;
	for (const name of html.getAttributeNames()) {
		html.removeAttribute(name);
	}
	document.head.innerHTML = "";
	document.body.innerHTML = "";
}
