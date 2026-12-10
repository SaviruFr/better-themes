import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["test/**/*.test.{ts,tsx}"],
		environment: "jsdom",
		environmentOptions: {
			// jsdom only enables Web Storage with a real origin
			jsdom: { url: "http://localhost:3000/" },
		},
		restoreMocks: true,
	},
});
