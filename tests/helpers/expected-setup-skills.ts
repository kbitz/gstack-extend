// Hardcoded independently of setup so a malformed SKILLS edit fails loudly
// instead of shrinking installer coverage. skill-protocols pins the exact list.
export const EXPECTED_SETUP_SKILLS = [
  'pair-review',
  'roadmap',
  'project-spec',
  'full-review',
  'gstack-extend-upgrade',
  'gstack-extend-init',
  'review-and-prep',
  'implement',
  'ship-and-land',
  'docs-ship',
  'plan-track',
] as const;

export type ExpectedSetupSkill = (typeof EXPECTED_SETUP_SKILLS)[number];
