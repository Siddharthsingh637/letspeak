# AGENTS.md — Let'sSpeak Engineering Constitution

## 1. Project Identity

Project: Let'sSpeak

Description: An AI-powered English-speaking practice platform where users discover conversation topics, spin a personalized topic wheel, get matched with compatible speaking partners, and practice English through real-time video and chat.

Architecture:
- Frontend: Next.js
- Backend: FastAPI
- Package manager: pnpm
- Python dependency manager: uv
- Monorepo orchestration: Turborepo

Read the existing codebase before making assumptions about its implementation.

## 2. Mandatory Rules — Every Agent

These instructions are mandatory for every AI agent, including primary agents, subagents, coding agents, debugging agents, and review agents.

1. Never start implementing a feature without understanding the existing architecture.
2. Never make assumptions about files, functions, API contracts, database schemas, or dependencies. Inspect them first.
3. Never overwrite working code without understanding its purpose.
4. Never introduce unnecessary dependencies.
5. Never duplicate existing functionality.
6. Never leave placeholder implementations, fake functionality, or unexplained TODOs.
7. Never claim that something works without testing it.
8. Never hide errors, suppress warnings unnecessarily, or bypass validation to make a build pass.
9. Never make unrelated changes while implementing a feature.
10. Never expose API keys, credentials, secrets, tokens, or environment variables.
11. Preserve existing functionality unless the requested task explicitly changes it.
12. If a requirement is ambiguous, ask for clarification rather than inventing product behavior.
13. Prefer simple, maintainable and production-conscious solutions over unnecessary abstraction.
14. Check the impact of changes across frontend, backend, database and shared contracts.
15. Do not modify generated files or lockfiles manually unless there is a specific technical reason.

## 3. Mandatory Tool Usage

### GSD — Planning and Execution

Use GSD for structured feature development.

For substantial tasks:
- Understand the requirement.
- Research the existing implementation.
- Break the work into small, verifiable tasks.
- Identify dependencies and risks.
- Create an implementation plan before coding.
- Execute in manageable stages.
- Verify each completed stage.
- Record progress and decisions.

Do not skip planning for complex features.

### Graphify — Codebase Understanding

Use Graphify when the project knowledge graph is installed and available.

- Consult the graph before exploring unfamiliar code relationships.
- Use graph queries to understand dependencies and architecture.
- Refresh the graph after significant structural changes.
- Do not treat generated graph information as more authoritative than actual source code.
- If Graphify is unavailable, inspect the source files directly and report the limitation.

### CodeRabbit — Code Review

Use CodeRabbit to review meaningful code changes before considering a feature complete.

Review for:
- Functional bugs.
- Security vulnerabilities.
- Authentication and authorization errors.
- API contract inconsistencies.
- Database and migration issues.
- Performance problems.
- Unhandled edge cases.
- Maintainability and code quality.

Resolve critical and high-severity findings before completion. Explain any accepted findings that remain unresolved.

Never claim a CodeRabbit review was completed unless it was actually executed.

If the CLI or authentication is unavailable, explicitly report that the review could not be performed.

## 4. Development Workflow

Follow this sequence for every substantial feature:

1. Requirement analysis.
2. Existing codebase inspection.
3. Technical planning.
4. Database and API contract design, where applicable.
5. Implementation.
6. Integration with existing modules.
7. Automated tests.
8. Build and type checks.
9. CodeRabbit review.
10. Bug fixes and regression testing.
11. Progress documentation.
12. Final implementation summary.

Do not mark a feature complete if its required tests are failing.

## 5. Design and UI/UX Standards

The interface must look professionally designed by a human product designer, not like generic AI-generated SaaS UI.

Design principles:

- Create a consistent design system.
- Use deliberate typography, spacing, alignment and visual hierarchy.
- Prioritize usability and clarity.
- Give every page a clear visual purpose.
- Use intentional layouts rather than repetitive card grids.
- Make interfaces feel polished, distinctive and product-specific.
- Use meaningful visual assets and icons.
- Use animations only when they improve interaction or storytelling.
- Ensure responsive behavior across mobile, tablet and desktop.
- Include proper loading, empty, success and error states.
- Ensure accessible contrast, keyboard navigation and clear focus states.

Avoid:
- Generic AI-generated dashboard layouts.
- Excessive gradients and glowing effects.
- Excessive glassmorphism.
- Random floating decorative elements.
- Unnecessary rounded cards everywhere.
- Emoji used as substitutes for professional interface icons.
- Inconsistent spacing and typography.
- Excessive animations.
- Fake charts, fake statistics and meaningless metrics.
- Repeated hero layouts that look like templates.

Every design decision must support the product's purpose.

For Let'sSpeak specifically:
- The product should feel conversational, welcoming and confidence-building.
- Video conversations must be the visual priority in the speaking experience.
- The spinning wheel should feel engaging and interactive.
- Topic selection must be understandable.
- Avoid overwhelming users who are nervous about speaking English.

## 6. Frontend Engineering Rules

- Use existing project conventions.
- Prefer reusable components when they provide genuine value.
- Keep business logic out of presentation components where practical.
- Use consistent naming conventions.
- Handle loading and error states.
- Validate user inputs.
- Avoid unnecessary client-side rendering.
- Avoid excessive use of useEffect.
- Maintain responsive layouts.
- Never hardcode secrets or production API URLs.
- Keep API communication organized in a dedicated layer.

## 7. Backend Engineering Rules

- Follow clean FastAPI application structure.
- Use Pydantic schemas for request and response validation.
- Keep routers, services, models and schemas organized.
- Use proper HTTP status codes.
- Implement authentication and authorization correctly.
- Validate and sanitize untrusted input.
- Use database transactions where needed.
- Handle exceptions explicitly.
- Never expose internal exception details to users.
- Protect WebSocket connections with appropriate authentication and authorization.
- Validate permissions for every conversation and chat operation.
- Never trust frontend-supplied user IDs for authorization decisions.

## 8. Database Rules

- Inspect existing models before changing schemas.
- Use migrations for schema changes.
- Never casually delete existing data.
- Add appropriate indexes and constraints.
- Use foreign keys and relationships correctly.
- Prevent duplicate matches and inconsistent session states.
- Keep database operations efficient.
- Document important schema decisions.

## 9. Security and Privacy

Let'sSpeak connects strangers through real-time communication.

Prioritize:
- Secure authentication.
- Protected user information.
- Authorized conversation access.
- Report and block functionality.
- Camera and microphone consent.
- Secure WebSocket connections.
- Input validation.
- Rate limiting for sensitive endpoints.
- Safe session termination.
- Protection against unauthorized access to chat history.

Never store sensitive information unnecessarily.

## 10. Mandatory Progress Documentation

The root-level `progress.md` is the single source of truth for development progress.

After every meaningful development step, update it immediately.

Record:
- Date.
- Feature or task.
- Files created.
- Files modified.
- Implementation details.
- Commands executed.
- Tests performed.
- Test results.
- Bugs discovered.
- Bugs fixed.
- CodeRabbit findings.
- Remaining issues.
- Next development step.

Do not wait until the end of a large task to document progress.

Never:
- Delete previous progress history.
- Claim unverified work is complete.
- Record a planned feature as an implemented feature.
- Hide failed tests.
- Invent test results.

Update the status accurately: PLANNED, IN PROGRESS, BLOCKED, TESTED or COMPLETED.

## 11. Git and Change Management

- Inspect git status before making changes.
- Never overwrite unrelated user modifications.
- Avoid destructive Git commands.
- Use meaningful commit messages when asked to commit.
- Keep changes focused.
- Do not commit secrets, credentials, local databases or generated artifacts.
- Review the final diff before reporting completion.

## 12. Completion Criteria

A task is complete only when:

- Requirements have been implemented.
- Existing functionality remains intact.
- Relevant tests have been executed.
- Build/type checks pass where applicable.
- Important errors have been resolved.
- CodeRabbit review has been performed when available and appropriate.
- Remaining review findings are documented.
- `progress.md` has been updated.
- The final response accurately describes what was and was not verified.

## 13. Final Agent Response

After every substantial task, provide:

1. What was implemented.
2. Files created or modified.
3. Technical decisions made.
4. Commands and tests executed.
5. Actual test results.
6. CodeRabbit review status.
7. Known limitations or unresolved issues.
8. Next recommended step.

Be precise. Never exaggerate completion.

**Core principle: Understand first. Plan carefully. Implement cleanly. Verify everything. Document every step.**