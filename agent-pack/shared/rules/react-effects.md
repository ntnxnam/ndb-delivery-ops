---
id: react-effects
scope: personal
apply: globs
globs:
  - "**/client/src/**/*.{js,jsx,ts,tsx}"
description: Prevent React useEffect infinite re-render loops
---

# React useEffect hygiene

Never ship infinite re-render loops (`Maximum update depth exceeded`).

## Forbidden
- Functions in `useEffect` dependency arrays without `useCallback`
- Objects/arrays created each render in dependency arrays without `useMemo`
- Effects that set state which re-triggers the same effect
- Auto-refetch when a list is empty after an error (request storm) — retry is a button

## Required
- Memoize every function/object that appears in a dependency array
- Exhaustive dependency arrays (`react-hooks/exhaustive-deps`)
- If a loop is detected: stop the app, fix the dependency, retest

## Checklist before merge
- [ ] Functions in deps use `useCallback`
- [ ] Objects in deps use `useMemo` or are constants
- [ ] No self-triggering setState loops
- [ ] Browser console shows no max-update-depth warnings
