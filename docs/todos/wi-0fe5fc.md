### [review:files=src/roadmap-gh/gh.ts|src/roadmap-gh/plan-pipeline.ts|src/roadmap-gh/doctor.ts] Align roadmap-gh injected runner context with the CLI guarantees
- **ID:** wi-0fe5fc
- **Filed by:** worker
- **Description:** Direct helper calls can pass relative roots, alternate environments, or absent paths under nested boundaries. Consider normalizing those inputs and forwarding a consistent env if these internal APIs gain a supported caller.
- **Evidence:** Continuation adversarial and testing findings. The normal CLI resolves roots absolutely, uses one process environment, and passes only the inputs it read to SOURCE. Revisit if adding a programmatic caller or broader input provenance.
- **Context:** Full continuation of draft PR #364 at 6969ab4.
- **Upstream severity:** INFORMATIONAL
- **Effort:** ? (user triages in /roadmap)
