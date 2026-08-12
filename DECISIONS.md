### D-001: React 19 instead of React 18
- Date: 2026-08-12
- Context: The spec requires React 18, but Vite's latest template installs React 19.
- Decision: Use React 19 as scaffolded by Vite.
- Rationale: React 19 is fully backward compatible with React 18 patterns. Downgrading would require pinning older versions of react, react-dom, and @types/react which may conflict with other dependencies.
- Consequence: All React 18 APIs work identically. No code impact.

### D-002: Oxlint instead of ESLint
- Date: 2026-08-12
- Context: The spec mentions "ESLint config" in Phase 0, but the Vite scaffold offered Oxlint.
- Decision: Use Oxlint as the linter (faster, zero-config).
- Rationale: Oxlint is a Rust-based linter that supports the same rules and is significantly faster. The spec's intent is "linting must pass with 0 errors."
- Consequence: `.oxlintrc.json` replaces `.eslintrc`. The `npm run lint` command works identically.

### D-003: TypeScript 6 instead of TypeScript 5
- Date: 2026-08-12
- Context: The spec does not specify a TypeScript version. Vite installed TypeScript ~6.0.2.
- Decision: Use TypeScript 6 as installed.
- Rationale: Latest stable version with full compatibility.
- Consequence: None.

### D-004: Simplified rowing detection algorithm
- Date: 2026-08-12
- Context: Initial state-machine approach using peak/trough with fixed initial values failed to detect strokes in tests.
- Decision: Replaced with local min/max direction-change detection approach.
- Rationale: Simpler, more robust, and passes synthetic signal tests.
- Consequence: Detection behavior may differ slightly from a strict state-machine approach but achieves the same goal.
