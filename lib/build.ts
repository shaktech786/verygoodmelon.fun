/**
 * The build this code belongs to: the commit it was built from. Read on the server only; a page carries
 * the value it was rendered with, and the version route answers with the one that is live. Empty where
 * there is no build to name (a local run, a test), which switches the stale-page check off.
 */
export const liveBuild = (): string => process.env.VERCEL_GIT_COMMIT_SHA ?? ''
