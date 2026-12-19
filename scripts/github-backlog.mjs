#!/usr/bin/env node
// Creates the Scrum backlog from backlog.json on GitHub: labels, sprint milestones, epic issues,
// PBI issues as sub-issues of their epic, "blocked by" links between PBIs, and the Item Type / Priority / Points /
// Iteration fields of the GitHub Project.
// Safe to re-run: anything that already exists is skipped (issues are matched by title prefix).
//
//   node scripts/github-backlog.mjs --dry-run      # show what would change
//   node scripts/github-backlog.mjs                # apply
//
// The repository and Project number come from "github" in backlog.json.
// Needs the GitHub CLI logged in with the project scope: gh auth refresh -s project

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

// --dry-run is the only option: nothing typed on the command line ever becomes part of a gh
// command (SonarQube: command argument injection)
const { values: args } = parseArgs({ options: { 'dry-run': { type: 'boolean', default: false } } });
const dryRun = args['dry-run'];
const backlog = JSON.parse(readFileSync(new URL('../backlog.json', import.meta.url), 'utf8'));

const repoMatch = /^([A-Za-z0-9][A-Za-z0-9-]*)\/([A-Za-z0-9._-]+)$/.exec(backlog.github.repo);
if (!repoMatch) {
  throw new Error(`backlog.json github.repo must look like owner/name: "${backlog.github.repo}"`);
}
if (!Number.isInteger(backlog.github.project) || backlog.github.project < 1) {
  throw new Error(
    `backlog.json github.project must be a Project number: ${backlog.github.project}`,
  );
}
const [, owner, repoName] = repoMatch;
const repo = `${owner}/${repoName}`;
const projectNumber = backlog.github.project;

const LABEL_STYLE = {
  epic: ['3E4B9E', 'One Görev of the design doc, parent of PBIs'],
  pbi: ['0E8A16', 'Product Backlog Item: fits in one sprint, split into tasks in Sprint Planning'],
  task: ['C5DEF5', 'Task inside a PBI, created in Sprint Planning'],
  bug: ['D73A4A', "Something isn't working"],
  idea: ['FEF2C0', 'An idea to improve the game, collected under PBI-54'],
  'old-plan': ['CCCCCC', 'From the backlog before the October 2026 design doc'],
  'priority:must': ['B60205', 'Core of the game, must be done'],
  'priority:should': ['FBCA04', 'Important, but can be cut'],
  'priority:could': ['C2E0C6', 'First to cut when time runs out (design doc §8)'],
  'area:shared': ['0E5A8A', 'Shared formula module, save schema, API types (packages/shared)'],
  'area:client': ['1D76DB', 'Game logic and state in the client'],
  'area:ui': ['5319E7', 'Phaser scenes, HTML panels, visuals, sound'],
  'area:server': ['0052CC', 'API, database, accounts, cheat checks'],
  'area:devops': ['006B75', 'Hosting, CI/CD, PWA, release'],
  'area:design': ['D4A72C', 'Balance simulation, playtests'],
  'area:docs': ['BFD4F2', 'Documentation, legal texts, team organisation'],
};
// Only these are ever deleted, so labels the team adds by hand survive a re-run
const GITHUB_DEFAULT_LABELS = [
  'accessibility',
  'documentation',
  'duplicate',
  'enhancement',
  'good first issue',
  'help wanted',
  'invalid',
  'question',
  'wontfix',
];
const PROJECT_FIELDS = [
  { name: 'Points', dataType: 'NUMBER' },
  { name: 'Priority', dataType: 'SINGLE_SELECT', options: ['Must', 'Should', 'Could'] },
  // "Type" is reserved by GitHub (built-in issue types), so the field is called "Item Type"
  { name: 'Item Type', dataType: 'SINGLE_SELECT', options: ['Epic', 'PBI', 'Task', 'Bug'] },
];
const PRIORITY_ORDER = ['Must', 'Should', 'Could'];

// --- gh helpers --------------------------------------------------------------------------------

function gh(ghArgs, input, attempt = 1) {
  try {
    return execFileSync('gh', ghArgs, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
  } catch (err) {
    // A connection error means the request never reached GitHub, so a retry cannot duplicate it
    if (attempt < 4 && /error connecting to/.test(err.stderr)) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000 * attempt);
      return gh(ghArgs, input, attempt + 1);
    }
    process.stderr.write(err.stderr ?? '');
    throw err;
  }
}

function api(path, { method = 'GET', body } = {}) {
  const out = gh(
    ['api', path, '--method', method, ...(body ? ['--input', '-'] : [])],
    body && JSON.stringify(body),
  );
  return out.trim() ? JSON.parse(out) : null;
}

function apiAll(path) {
  return JSON.parse(gh(['api', path, '--paginate', '--slurp'])).flat();
}

function graphql(query, variables = {}) {
  const ghArgs = ['api', 'graphql', '-f', `query=${query}`];
  for (const [key, value] of Object.entries(variables)) {
    if (value === undefined || value === null) continue;
    ghArgs.push(typeof value === 'number' ? '-F' : '-f', `${key}=${value}`);
  }
  return JSON.parse(gh(ghArgs)).data;
}

/** Runs a write, or only logs it with --dry-run (then returns null). */
function change(description, write) {
  console.log(`${dryRun ? '[dry-run] ' : ''}+ ${description}`);
  return dryRun ? null : write();
}

// --- 1. labels ---------------------------------------------------------------------------------

function syncLabels() {
  const existing = new Set(apiAll(`repos/${repo}/labels?per_page=100`).map((l) => l.name));
  for (const name of backlog.labels) {
    if (existing.has(name)) continue;
    const [color, description] = LABEL_STYLE[name] ?? ['EDEDED', ''];
    change(`label ${name}`, () =>
      api(`repos/${repo}/labels`, { method: 'POST', body: { name, color, description } }),
    );
  }
  for (const name of GITHUB_DEFAULT_LABELS) {
    if (!existing.has(name) || backlog.labels.includes(name)) continue;
    change(`delete unused default label "${name}"`, () =>
      api(`repos/${repo}/labels/${encodeURIComponent(name)}`, { method: 'DELETE' }),
    );
  }
}

// --- 2. milestones -----------------------------------------------------------------------------

function syncMilestones() {
  const milestones = new Map(
    apiAll(`repos/${repo}/milestones?state=all&per_page=100`).map((m) => [m.title, m.number]),
  );
  for (const sprint of backlog.sprints) {
    if (milestones.has(sprint.name)) continue;
    const created = change(`milestone ${sprint.name} (${sprint.start} – ${sprint.end})`, () =>
      api(`repos/${repo}/milestones`, {
        method: 'POST',
        body: {
          title: sprint.name,
          description: `${sprint.start} – ${sprint.end}: ${sprint.goal}`,
          due_on: `${sprint.end}T12:00:00Z`,
        },
      }),
    );
    milestones.set(sprint.name, created?.number);
  }
  return milestones;
}

// --- 3 + 4. epic and PBI issues ----------------------------------------------------------------

function itemsOf(epic) {
  return backlog.items.filter((item) => item.epic === epic.id);
}

function topPriority(items) {
  return PRIORITY_ORDER.find((p) => items.some((item) => item.priority === p));
}

/** "§3.1, §3.4" linking to the design doc on main. */
function docLink(sections) {
  const url = `https://github.com/${repo}/blob/main/${backlog.designDoc}`;
  return `[${sections.map((s) => `§${s}`).join(', ')}](${url})`;
}

function epicBody(epic) {
  const items = itemsOf(epic);
  return [
    epic.description,
    '',
    `Design doc: ${docLink(epic.doc)}`,
    '',
    `**${items.length} PBIs**, linked below as sub-issues. Each PBI is split into tasks in Sprint Planning.`,
  ].join('\n');
}

function itemBody(item, epicIssue) {
  return [
    item.title,
    '',
    '### Acceptance criteria',
    ...item.acceptance_criteria.map((c) => `- [ ] ${c}`),
    '',
    '### Details',
    `- Type: ${item.type}`,
    `- Priority: ${item.priority}`,
    `- Sprint: ${item.sprint}`,
    ...(item.points === undefined ? [] : [`- Points: ${item.points}`]),
    `- Design doc: ${docLink(item.doc)}`,
    `- Epic: ${epicIssue?.number ? `#${epicIssue.number}` : item.epic}`,
    '',
    '### Definition of Done',
    '- [ ] Acceptance criteria checked by the PO',
    '- [ ] Tests added; ci and the SonarQube quality gate are green',
    '- [ ] Reviewed by a teammate and merged to main',
    '- [ ] Works on staging',
  ].join('\n');
}

/**
 * Whether an issue is the PBI's (or epic's) own: its title starts with the id and goes on with the title. The tasks of
 * Sprint Planning are titled "PBI-30 · Code Review", so the bare prefix would take a task for its PBI (#501).
 */
function isOwnIssue(title, titlePrefix) {
  return title.startsWith(titlePrefix) && !title.slice(titlePrefix.length).startsWith('·');
}

async function ensureIssue(issues, titlePrefix, fields) {
  const existing = issues.find((i) => isOwnIssue(i.title, titlePrefix));
  if (existing) return existing;
  const created = change(`issue "${fields.title}"`, () =>
    api(`repos/${repo}/issues`, { method: 'POST', body: fields }),
  );
  if (!created) return null;
  issues.push(created);
  await sleep(1000); // GitHub asks for >= 1 s between content-creating requests
  return created;
}

async function syncIssues(milestones) {
  const issues = apiAll(`repos/${repo}/issues?state=all&per_page=100`).filter(
    (i) => !i.pull_request,
  );
  const epicIssues = new Map();
  for (const epic of backlog.epics) {
    const title = `${epic.id}: ${epic.title}`;
    epicIssues.set(
      epic.id,
      await ensureIssue(issues, `${epic.id}: `, { title, body: epicBody(epic), labels: ['epic'] }),
    );
  }
  const itemIssues = new Map();
  for (const item of backlog.items) {
    const epicIssue = epicIssues.get(item.epic);
    itemIssues.set(
      item.id,
      await ensureIssue(issues, `${item.id} `, {
        title: `${item.id} ${item.short_title}`,
        body: itemBody(item, epicIssue),
        labels: [
          item.type.toLowerCase(),
          `priority:${item.priority.toLowerCase()}`,
          `area:${item.area}`,
        ],
        milestone: milestones.get(item.sprint),
      }),
    );
  }
  return { epicIssues, itemIssues };
}

// --- 5. sub-issues -----------------------------------------------------------------------------

function syncSubIssues({ epicIssues, itemIssues }) {
  for (const epic of backlog.epics) {
    const epicIssue = epicIssues.get(epic.id);
    const linkedIds = new Set(
      epicIssue
        ? apiAll(`repos/${repo}/issues/${epicIssue.number}/sub_issues?per_page=100`).map(
            (i) => i.id,
          )
        : [],
    );
    for (const item of itemsOf(epic)) {
      const itemIssue = itemIssues.get(item.id);
      if (itemIssue && linkedIds.has(itemIssue.id)) continue;
      change(`sub-issue ${item.id} -> ${epic.id}`, () =>
        api(`repos/${repo}/issues/${epicIssue.number}/sub_issues`, {
          method: 'POST',
          body: { sub_issue_id: itemIssue.id },
        }),
      );
    }
  }
}

// --- 5b. "blocked by" dependencies -------------------------------------------------------------

/** Adds the missing "blocked by" links from each PBI's blocked_by list; never removes links. */
function syncDependencies({ itemIssues }) {
  for (const item of backlog.items) {
    if (!item.blocked_by?.length) continue;
    const issue = itemIssues.get(item.id);
    const linked = new Set(
      issue
        ? apiAll(`repos/${repo}/issues/${issue.number}/dependencies/blocked_by?per_page=100`).map(
            (i) => i.id,
          )
        : [],
    );
    for (const depId of item.blocked_by) {
      const dep = itemIssues.get(depId);
      if (dep && linked.has(dep.id)) continue;
      change(`${item.id} blocked by ${depId}`, () =>
        api(`repos/${repo}/issues/${issue.number}/dependencies/blocked_by`, {
          method: 'POST',
          body: { issue_id: dep.id },
        }),
      );
    }
  }
}

// --- 6. GitHub Project -------------------------------------------------------------------------

function loadProject() {
  const data = graphql(
    `
      query ($owner: String!, $number: Int!) {
        user(login: $owner) {
          projectV2(number: $number) {
            id
            title
            url
            repositories(first: 20) {
              nodes {
                nameWithOwner
              }
            }
            fields(first: 50) {
              nodes {
                ... on ProjectV2FieldCommon {
                  id
                  name
                  dataType
                }
                ... on ProjectV2SingleSelectField {
                  options {
                    id
                    name
                  }
                }
                ... on ProjectV2IterationField {
                  configuration {
                    iterations {
                      id
                      title
                    }
                  }
                }
              }
            }
          }
        }
      }
    `,
    { owner, number: projectNumber },
  );
  const project = data.user.projectV2;
  if (!project) throw new Error(`Project ${projectNumber} not found for user ${owner}`);
  return project;
}

function loadProjectItems(projectId) {
  const items = new Map();
  let after;
  do {
    const page = graphql(
      `
        query ($id: ID!, $after: String) {
          node(id: $id) {
            ... on ProjectV2 {
              items(first: 100, after: $after) {
                pageInfo {
                  hasNextPage
                  endCursor
                }
                nodes {
                  id
                  content {
                    ... on Issue {
                      number
                      repository {
                        nameWithOwner
                      }
                    }
                  }
                  fieldValues(first: 30) {
                    nodes {
                      ... on ProjectV2ItemFieldNumberValue {
                        number
                        field {
                          ... on ProjectV2FieldCommon {
                            name
                          }
                        }
                      }
                      ... on ProjectV2ItemFieldSingleSelectValue {
                        name
                        field {
                          ... on ProjectV2FieldCommon {
                            name
                          }
                        }
                      }
                      ... on ProjectV2ItemFieldIterationValue {
                        title
                        field {
                          ... on ProjectV2FieldCommon {
                            name
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      `,
      { id: projectId, after },
    ).node.items;
    for (const item of page.nodes) {
      if (item.content?.repository?.nameWithOwner !== repo) continue;
      const values = Object.fromEntries(
        item.fieldValues.nodes
          .filter((v) => v.field)
          .map((v) => [v.field.name, v.number ?? v.name ?? v.title]),
      );
      items.set(item.content.number, { id: item.id, values });
    }
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : undefined;
  } while (after);
  return items;
}

/** How a value is written to a project field: single-select option, iteration or plain number. */
function fieldValueInput(field, value) {
  const option = field.options?.find((o) => o.name === value);
  if (option) return { kind: 'singleSelectOptionId', type: 'String!', value: option.id };
  const iteration = field.configuration?.iterations.find((i) => i.title === value);
  if (iteration) return { kind: 'iterationId', type: 'String!', value: iteration.id };
  if (!field.options && !field.configuration) return { kind: 'number', type: 'Float!', value };
  return null;
}

function syncProject({ epicIssues, itemIssues }) {
  let project = loadProject();
  console.log(`Project: ${project.title} (${project.url})`);

  if (!project.repositories.nodes.some((r) => r.nameWithOwner === repo)) {
    change(`link project to ${repo}`, () =>
      gh(['project', 'link', String(projectNumber), '--owner', owner, '--repo', repo]),
    );
  }

  const missingFields = PROJECT_FIELDS.filter(
    (f) => !project.fields.nodes.some((n) => n.name === f.name),
  );
  for (const field of missingFields) {
    change(`project field ${field.name}`, () =>
      gh([
        'project',
        'field-create',
        String(projectNumber),
        '--owner',
        owner,
        '--name',
        field.name,
        '--data-type',
        field.dataType,
        ...(field.options ? ['--single-select-options', field.options.join(',')] : []),
      ]),
    );
  }
  if (missingFields.length && !dryRun) project = loadProject();

  const fieldByName = new Map(project.fields.nodes.map((f) => [f.name, f]));
  const items = loadProjectItems(project.id);

  // Points stay empty until the team estimates in Sprint Planning; Iteration is set when the field exists
  if (!fieldByName.has('Iteration')) {
    console.warn('! Project has no "Iteration" field: sprints are set as milestones only');
  }
  const wanted = [
    ...backlog.epics.map((epic) => ({
      issue: epicIssues.get(epic.id),
      values: { 'Item Type': 'Epic', Priority: topPriority(itemsOf(epic)) },
    })),
    ...backlog.items.map((item) => ({
      issue: itemIssues.get(item.id),
      values: {
        'Item Type': item.type,
        Priority: item.priority,
        Points: item.points,
        Iteration: fieldByName.has('Iteration') ? item.sprint : undefined,
      },
    })),
  ];

  for (const { issue, values } of wanted) {
    if (!issue) {
      change('add new issue to project and set its fields', () => null);
      continue;
    }
    let item = items.get(issue.number);
    if (!item) {
      const added = change(`project item #${issue.number}`, () =>
        graphql(
          `
            mutation ($project: ID!, $content: ID!) {
              addProjectV2ItemById(input: { projectId: $project, contentId: $content }) {
                item {
                  id
                }
              }
            }
          `,
          { project: project.id, content: issue.node_id },
        ),
      );
      item = { id: added?.addProjectV2ItemById.item.id, values: {} };
    }
    for (const [fieldName, value] of Object.entries(values)) {
      if (value === undefined || item.values[fieldName] === value) continue;
      const field = fieldByName.get(fieldName);
      const input = field && fieldValueInput(field, value);
      if (!input) {
        console.warn(`! #${issue.number}: project field "${fieldName}" has no value "${value}"`);
        continue;
      }
      change(`#${issue.number} ${fieldName} = ${value}`, () =>
        graphql(
          `mutation($project: ID!, $item: ID!, $field: ID!, $value: ${input.type}) {
            updateProjectV2ItemFieldValue(input: {
              projectId: $project, itemId: $item, fieldId: $field,
              value: { ${input.kind}: $value }
            }) { projectV2Item { id } }
          }`,
          { project: project.id, item: item.id, field: field.id, value: input.value },
        ),
      );
    }
  }
}

// --- summary -----------------------------------------------------------------------------------

function printSummary({ epicIssues, itemIssues }) {
  const num = (issue) => (issue ? `#${issue.number}` : '(new)');
  console.log('\n| ID | Issue | Title | Type | Priority | Sprint | Area | Epic |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const i of backlog.items) {
    console.log(
      `| ${i.id} | ${num(itemIssues.get(i.id))} | ${i.short_title} | ${i.type} | ${i.priority} | ` +
        `${i.sprint} | ${i.area} | ${i.epic} ${num(epicIssues.get(i.epic))} |`,
    );
  }
  console.log(`\n${backlog.epics.length} epics, ${backlog.items.length} PBIs.`);
}

console.log(`${dryRun ? 'DRY RUN: ' : ''}${repo}, project ${projectNumber}\n`);
syncLabels();
const milestones = syncMilestones();
const issues = await syncIssues(milestones);
syncSubIssues(issues);
syncDependencies(issues);
syncProject(issues);
printSummary(issues);
