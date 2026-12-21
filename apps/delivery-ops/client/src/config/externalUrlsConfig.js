// No hardcoded VM default — external URL comes only from env (REACT_APP_PROJECT_PLAN_CREATOR_URL)
// or team config; missing → hide the nav item.
export const PROJECT_PLAN_CREATOR_URL = process.env.REACT_APP_PROJECT_PLAN_CREATOR_URL || null;
