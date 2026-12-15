# Issue type groups

Implementation: `shared/src/services/issueGroupsService.ts`.

| Group | Types | Work class |
|---|---|---|
| Project Hierarchy | Feature, Initiative, Epic, X-FEAT, Capability | Portfolio (exclude from sprint velocity) |
| Bug | Bug | Dev |
| Improvement | Improvement | Dev |
| Dev Code | Task, Unit Test | Dev |
| Test | Test | QA |
| Everything Else | all other | Dev (default) |

QA work = `issueType = Test`. Everything else defaults to Dev for
work-type classification.
