#!/usr/bin/env node

import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const LINEAR_API_URL = "https://api.linear.app/graphql";
const DEFAULT_TEAM_NAME = "OurEchoes.org";
const DEFAULT_TEAM_KEY = "OE";
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..", "..");
const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const teamNameArg = argv.find((arg) => arg.startsWith("--team-name="));
const teamKeyArg = argv.find((arg) => arg.startsWith("--team-key="));
const TEAM_NAME = teamNameArg ? teamNameArg.split("=")[1] : DEFAULT_TEAM_NAME;
const TEAM_KEY = teamKeyArg ? teamKeyArg.split("=")[1] : DEFAULT_TEAM_KEY;
loadLocalEnvFiles();
const API_KEY = process.env.LINEAR_API_KEY ?? process.env.LINEAR_TOKEN ?? "";

const PROJECT_SEEDS = [
  {
    name: "Core Multisite Foundation",
    description:
      "Phases 1-5 from docs/plans/our-echoes-multisite-plan.md. Focuses on clone baseline, routing, tenancy, and template/theme foundations.",
    issues: [
      {
        title: "Phase 1: Baseline clone and architecture foundation",
        status: "completed",
        summary:
          "Preserve baseline parity while documenting single-site boundaries and migration constraints.",
        acceptance: [
          "Source memorial app is cloned with baseline UX parity.",
          "Architecture boundaries for multisite migration are documented.",
        ],
      },
      {
        title: "Phase 2: Canonical domain and tenant host routing",
        status: "completed",
        summary:
          "Enforce .org canonical host behavior and tenant routing guard rails.",
        acceptance: [
          "ourechoes.com and www permanently redirect to .org.",
          "Tenant hosts resolve through *.ourechoes.org with reserved slug guards.",
        ],
      },
      {
        title: "Phase 3: Tenant schema, role model, and strict RLS",
        status: "completed",
        summary:
          "Maintain canonical role taxonomy and deny-by-default RLS enforcement.",
        acceptance: [
          "Tenant membership tables and role enums are in place.",
          "Site-scoped data access is protected by strict RLS policies.",
        ],
      },
      {
        title: "Phase 4: Template-on-create and admin starter UX",
        status: "completed",
        summary:
          "Self-serve memorial creation seeds editable starter content with direct edit entry points.",
        acceptance: [
          "Create flow provisions site and starter data for a new Memorial Owner.",
          "Site setup/admin entry points allow direct upload and edit workflows.",
        ],
      },
      {
        title: "Phase 5: Theme catalog and layout version governance",
        status: "completed",
        summary:
          "Evolve from theme catalog scaffolding to full migration preview/rollback governance.",
        acceptance: [
          "Platform-managed theme catalog supports publish and retire actions.",
          "Site migration flow supports preview, opt-in, and rollback.",
        ],
      },
    ],
  },
  {
    name: "Memorial Experience and Donations",
    description:
      "Phases 6-8 from plan record with dignity-first mission messaging and donation implementation.",
    issues: [
      {
        title: "Phase 6: Origin-story surfaces and content governance",
        status: "in_progress",
        summary:
          "Add mission/origin storytelling with platform-managed copy and per-surface visibility controls.",
        acceptance: [
          "Homepage and Our Story surfaces include configurable mission content.",
          "Platform Owner and Platform Admin can edit copy without code changes.",
        ],
      },
      {
        title: "Phase 7: Donation UX and content guidelines",
        status: "in_progress",
        summary:
          "Design non-intrusive, no-ads-aligned donation prompts across platform and memorial surfaces.",
        acceptance: [
          "Donation prompts remain optional and low-emphasis.",
          "Prompt frequency and placement rules avoid interrupting memorial tasks.",
        ],
      },
      {
        title: "Phase 8: Donation architecture and admin controls",
        status: "pending",
        summary:
          "Build server-side donation intent/webhook flows with idempotent processing and admin reporting.",
        acceptance: [
          "Webhook verification and retry-safe processing are implemented.",
          "Donation admin dashboard exposes totals, trends, and failure states.",
        ],
      },
    ],
  },
  {
    name: "Governance, Moderation, and Compliance",
    description:
      "Phases 9 and 12 plus recurring governance checkpoints tied to architecture and ADR memory updates.",
    issues: [
      {
        title: "Phase 9: Policy/legal docs and moderation controls",
        status: "in_progress",
        summary:
          "Publish policy docs and implement moderation/suspension workflow with auditability.",
        acceptance: [
          "Acceptable Use, Privacy, and Terms docs are versioned and published.",
          "Platform Admin moderation actions capture reason codes and timestamps.",
        ],
      },
      {
        title: "Phase 12: Compliance, security, testing, and release gates",
        status: "pending",
        summary:
          "Complete security and launch matrix including RLS, donations, moderation, and reporting checks.",
        acceptance: [
          "Required phase test matrix is automated and green.",
          "Release checklist includes policy, transparency, and mission-tone sign-offs.",
        ],
      },
      {
        title: "Governance checkpoint cadence across phases",
        status: "pending",
        summary:
          "Ensure each phase updates architecture docs, ADR index, and memory changelog entries.",
        acceptance: [
          "Every phase transition has linked architecture, ADR, and memory updates.",
          "Canonical role terminology is preserved in governance artifacts.",
        ],
      },
    ],
  },
  {
    name: "Platform Infra and Observability",
    description:
      "Infra tasks spanning Vercel, Supabase, and PostHog plus media reporting phases 10-11.",
    issues: [
      {
        title: "Infra: Vercel domains, envs, and deployment guard rails",
        status: "pending",
        summary:
          "Harden Vercel setup for canonical domain handling, environment parity, and release safety.",
        acceptance: [
          "Domain and environment variables are consistent across preview and production.",
          "Deployment checks enforce required build/test gates before promotion.",
        ],
      },
      {
        title: "Infra: Supabase migration and RLS verification automation",
        status: "in_progress",
        summary:
          "Automate migration execution and policy verification for tenant-isolation guarantees.",
        acceptance: [
          "Migration pipeline applies schema changes predictably per environment.",
          "RLS regression checks fail fast on cross-tenant leakage.",
        ],
      },
      {
        title: "Infra: PostHog event taxonomy for product and reliability",
        status: "pending",
        summary:
          "Define telemetry event taxonomy for onboarding, donations, and moderation journeys.",
        acceptance: [
          "Event names and properties are documented with ownership.",
          "Key conversion and reliability funnels are measurable end-to-end.",
        ],
      },
      {
        title: "Phase 10: Media reporting (now)",
        status: "in_progress",
        summary:
          "Implement privacy-safe per-site/global media usage reporting and admin insights.",
        acceptance: [
          "Reporting captures upload counts, failures, and storage trends.",
          "Retention defaults favor aggregate insights over raw long-lived events.",
        ],
      },
      {
        title: "Phase 11: Media enforcement limits (later)",
        status: "pending",
        summary:
          "Define and roll out media upload/storage limits only after phase-10 evidence.",
        acceptance: [
          "Thresholds are justified by observed reporting data.",
          "Rollout supports overrides, communication templates, and rollback controls.",
        ],
      },
    ],
  },
];

function issueDescription(seedIssue) {
  const lines = [seedIssue.summary, "", "Acceptance criteria:"];
  for (const item of seedIssue.acceptance) {
    lines.push(`- ${item}`);
  }
  return lines.join("\n");
}

function loadLocalEnvFiles() {
  const mergedFileEnv = {};
  const envPaths = [
    path.join(REPO_ROOT, ".env"),
    path.join(REPO_ROOT, ".env.local"),
  ];

  for (const envPath of envPaths) {
    if (!existsSync(envPath)) {
      continue;
    }
    dotenv.config({
      path: envPath,
      processEnv: mergedFileEnv,
      override: true,
      quiet: true,
    });
  }

  // Preserve explicitly exported shell variables.
  for (const [key, value] of Object.entries(mergedFileEnv)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function formatError(error) {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function parseJsonSafely(rawText) {
  try {
    return JSON.parse(rawText);
  } catch {
    return null;
  }
}

function truncate(text, max = 1200) {
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, max)}... [truncated]`;
}

function formatGraphQLErrors(errors) {
  if (!Array.isArray(errors) || errors.length === 0) {
    return "";
  }
  return errors
    .map((entry, index) => {
      const message = entry?.message ?? "Unknown GraphQL error";
      const code = entry?.extensions?.code
        ? ` code=${entry.extensions.code}`
        : "";
      const path = Array.isArray(entry?.path) ? ` path=${entry.path.join(".")}` : "";
      return `${index + 1}) ${message}${code}${path}`;
    })
    .join("\n");
}

function pickState(states, status) {
  const byType = new Map();
  for (const state of states) {
    if (!byType.has(state.type)) {
      byType.set(state.type, state);
    }
  }

  if (status === "completed") {
    return byType.get("completed") ?? null;
  }
  if (status === "in_progress") {
    return byType.get("started") ?? byType.get("inProgress") ?? null;
  }
  return byType.get("unstarted") ?? byType.get("backlog") ?? null;
}

function authHeaderValue(rawToken) {
  const token = rawToken.trim();
  if (!token) {
    return token;
  }
  // Accept both pre-prefixed OAuth values and direct API keys.
  return token;
}

async function linearGraphQL(operationName, query, variables = {}) {
  const response = await fetch(LINEAR_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeaderValue(API_KEY),
    },
    body: JSON.stringify({ query, variables }),
  });

  const rawBody = await response.text();
  const payload = parseJsonSafely(rawBody);

  if (!response.ok) {
    const lines = [
      `Linear API request failed during ${operationName} (HTTP ${response.status}).`,
    ];
    if (payload?.errors?.length) {
      lines.push("GraphQL errors:");
      lines.push(formatGraphQLErrors(payload.errors));
    } else if (payload?.message) {
      lines.push(`API message: ${payload.message}`);
    } else if (rawBody) {
      lines.push(`Raw response body: ${truncate(rawBody)}`);
    }
    throw new Error(lines.join("\n"));
  }

  if (!payload || typeof payload !== "object") {
    throw new Error(
      `Linear API ${operationName} returned a non-JSON response body.\nRaw response body: ${truncate(rawBody)}`,
    );
  }

  if (payload.errors?.length) {
    throw new Error(
      `Linear API returned GraphQL errors during ${operationName}.\n${formatGraphQLErrors(payload.errors)}`,
    );
  }
  if (!payload.data) {
    throw new Error(
      `Linear API ${operationName} returned no data payload.\nRaw response body: ${truncate(rawBody)}`,
    );
  }
  return payload.data;
}

function printSeedPreview() {
  console.log("Dry run: no Linear API calls were made.");
  console.log(`Team: ${TEAM_NAME} (${TEAM_KEY})`);
  for (const project of PROJECT_SEEDS) {
    console.log(`\nProject: ${project.name}`);
    for (const issue of project.issues) {
      console.log(`- [${issue.status}] ${issue.title}`);
    }
  }
}

async function getOrCreateTeam() {
  const teamQuery = `
    query Teams {
      teams(first: 250) {
        nodes {
          id
          key
          name
        }
      }
    }
  `;
  const existing = await linearGraphQL("Teams query", teamQuery);
  const teamNode =
    existing.teams.nodes.find((team) => team.key === TEAM_KEY) ??
    existing.teams.nodes.find((team) => team.name === TEAM_NAME);
  if (teamNode) {
    return { team: teamNode, created: false };
  }

  const createMutation = `
    mutation TeamCreate($input: TeamCreateInput!) {
      teamCreate(input: $input) {
        success
        team {
          id
          key
          name
        }
      }
    }
  `;
  let created;
  try {
    created = await linearGraphQL("Team create", createMutation, {
      input: {
        key: TEAM_KEY,
        name: TEAM_NAME,
        description: "Tracking workspace for ourechoes.org multisite migration",
      },
    });
  } catch (error) {
    if (!TEAM_KEY) {
      throw error;
    }
    // Some workspaces enforce key constraints; retry creation without explicit key.
    created = await linearGraphQL("Team create (fallback without key)", createMutation, {
      input: {
        name: TEAM_NAME,
        description: "Tracking workspace for ourechoes.org multisite migration",
      },
    });
  }
  if (!created.teamCreate.success || !created.teamCreate.team) {
    throw new Error("Team creation failed");
  }
  return { team: created.teamCreate.team, created: true };
}

async function getOrCreateProject(teamId, seedProject) {
  const projectsQuery = `
    query Projects {
      projects(first: 250) {
        nodes {
          id
          name
          teams {
            nodes {
              id
            }
          }
        }
      }
    }
  `;
  const existing = await linearGraphQL("Projects query", projectsQuery);
  const match = existing.projects.nodes.find((project) => {
    if (project.name !== seedProject.name) {
      return false;
    }
    return project.teams.nodes.some((team) => team.id === teamId);
  });
  if (match) {
    return { project: match, created: false };
  }

  const createMutation = `
    mutation ProjectCreate($input: ProjectCreateInput!) {
      projectCreate(input: $input) {
        success
        project {
          id
          name
        }
      }
    }
  `;
  const created = await linearGraphQL("Project create", createMutation, {
    input: {
      name: seedProject.name,
      description: seedProject.description,
      teamIds: [teamId],
    },
  });
  if (!created.projectCreate.success || !created.projectCreate.project) {
    throw new Error(`Project creation failed for ${seedProject.name}`);
  }
  return { project: created.projectCreate.project, created: true };
}

async function fetchWorkflowStates() {
  const workflowStatesQuery = `
    query WorkflowStates {
      workflowStates(first: 250) {
        nodes {
          id
          name
          type
          team {
            id
          }
        }
      }
    }
  `;
  const data = await linearGraphQL("Workflow states query", workflowStatesQuery);
  return data.workflowStates.nodes;
}

async function listProjectIssues(projectId) {
  const projectIssuesQuery = `
    query ProjectIssues($projectId: String!) {
      project(id: $projectId) {
        id
        issues(first: 250) {
          nodes {
            id
            identifier
            title
            state {
              id
              type
              name
            }
          }
        }
      }
    }
  `;
  const data = await linearGraphQL("Project issues query", projectIssuesQuery, { projectId });
  return data.project?.issues?.nodes ?? [];
}

async function updateIssueState(issueId, stateId) {
  const issueUpdateMutation = `
    mutation IssueUpdate($id: String!, $input: IssueUpdateInput!) {
      issueUpdate(id: $id, input: $input) {
        success
        issue {
          id
          identifier
          title
          state {
            id
            type
            name
          }
        }
      }
    }
  `;
  const updated = await linearGraphQL("Issue update", issueUpdateMutation, {
    id: issueId,
    input: { stateId },
  });
  if (!updated.issueUpdate.success || !updated.issueUpdate.issue) {
    throw new Error(`Issue state update failed for ${issueId}`);
  }
  return updated.issueUpdate.issue;
}

async function createIssue(teamId, projectId, seedIssue, stateId) {
  const issueMutation = `
    mutation IssueCreate($input: IssueCreateInput!) {
      issueCreate(input: $input) {
        success
        issue {
          id
          identifier
          title
          state {
            id
            type
            name
          }
        }
      }
    }
  `;
  const input = {
    teamId,
    projectId,
    title: seedIssue.title,
    description: issueDescription(seedIssue),
  };
  if (stateId) {
    input.stateId = stateId;
  }
  const created = await linearGraphQL("Issue create", issueMutation, { input });
  if (!created.issueCreate.success || !created.issueCreate.issue) {
    throw new Error(`Issue creation failed for ${seedIssue.title}`);
  }
  return created.issueCreate.issue;
}

async function main() {
  if (dryRun) {
    printSeedPreview();
    return;
  }

  if (!API_KEY) {
    throw new Error(
      "Missing LINEAR_API_KEY or LINEAR_TOKEN. Export one of them before running this script.",
    );
  }

  const viewerQuery = `
    query Viewer {
      viewer {
        id
        name
      }
    }
  `;
  const viewer = await linearGraphQL("Viewer query", viewerQuery);
  console.log(`Authenticated as: ${viewer.viewer.name}`);

  const { team, created: teamCreated } = await getOrCreateTeam();
  console.log(
    `${teamCreated ? "Created" : "Using existing"} team: ${team.name} (${team.key})`,
  );

  const allStates = await fetchWorkflowStates();
  const teamStates = allStates.filter((state) => state.team?.id === team.id);
  if (!teamStates.length) {
    throw new Error("No workflow states were found for the target team.");
  }

  const summary = {
    team,
    projects: [],
    issues: {
      created: [],
      reused: [],
      stateUpdated: [],
    },
  };

  for (const projectSeed of PROJECT_SEEDS) {
    const { project, created: projectCreated } = await getOrCreateProject(
      team.id,
      projectSeed,
    );
    summary.projects.push({
      id: project.id,
      name: project.name,
      created: projectCreated,
    });
    console.log(
      `${projectCreated ? "Created" : "Using existing"} project: ${project.name}`,
    );

    const existingIssues = await listProjectIssues(project.id);
    const issueByTitle = new Map(
      existingIssues.map((issue) => [issue.title.trim().toLowerCase(), issue]),
    );

    for (const issueSeed of projectSeed.issues) {
      const state = pickState(teamStates, issueSeed.status);
      const lookupKey = issueSeed.title.trim().toLowerCase();
      const existingIssue = issueByTitle.get(lookupKey);

      if (existingIssue) {
        summary.issues.reused.push({
          id: existingIssue.id,
          identifier: existingIssue.identifier,
          title: existingIssue.title,
          project: project.name,
        });
        console.log(`Reused issue: ${existingIssue.identifier} ${existingIssue.title}`);

        if (state?.id && existingIssue.state?.id !== state.id) {
          const updatedIssue = await updateIssueState(existingIssue.id, state.id);
          summary.issues.stateUpdated.push({
            id: updatedIssue.id,
            identifier: updatedIssue.identifier,
            title: updatedIssue.title,
            project: project.name,
            state: updatedIssue.state?.name ?? updatedIssue.state?.type ?? "unknown",
          });
          console.log(
            `Updated issue state: ${updatedIssue.identifier} -> ${updatedIssue.state?.name ?? updatedIssue.state?.type ?? "unknown"}`,
          );
        }
        continue;
      }

      const issue = await createIssue(team.id, project.id, issueSeed, state?.id);
      issueByTitle.set(lookupKey, issue);
      summary.issues.created.push({
        id: issue.id,
        identifier: issue.identifier,
        title: issue.title,
        project: project.name,
      });
      console.log(`Created issue: ${issue.identifier} ${issue.title}`);
    }
  }

  console.log("\nSeed complete.");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(`Seed failed: ${formatError(error)}`);
  process.exitCode = 1;
});
