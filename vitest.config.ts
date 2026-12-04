import path from "path";
import { defineConfig } from "vitest/config";

// Unit tests for pure logic in lib/, plus server-render smoke tests for components.
// Tests live next to the code as *.test.ts(x).
export default defineConfig({
    resolve: {
        alias: { "@": path.resolve(__dirname) },
    },
    esbuild: { jsx: "automatic" },
    test: {
        include: ["lib/**/*.test.ts", "components/**/*.test.tsx"],
        environment: "node",
    },
});
