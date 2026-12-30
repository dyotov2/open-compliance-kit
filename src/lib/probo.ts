import type { Raw, RawTask } from './progress';

/** The person has to sign in, or sign in again. */
export class SignedOut extends Error {}
export interface Company { id: string; name: string; joined: boolean }
/** What Probo holds, with the name our framework has there. */
export type Reading = Raw & { framework: string | null };

interface Page<T> { totalCount: number; pageInfo: { hasNextPage: boolean; endCursor: string | null }; edges: { node: T }[] }

/** One question to Probo with the visitor's own sign-in. Any error in the answer counts as a failure. */
async function send<T>(api: 'connect' | 'console', body: BodyInit, headers: HeadersInit = {}, seconds = 20): Promise<T> {
  const response = await fetch(`/api/${api}/v1/graphql`, { method: 'POST', body, headers, cache: 'no-store', signal: AbortSignal.timeout(seconds * 1000) });
  if (response.status === 401) throw new SignedOut();
  const { data, errors } = await response.json();
  if (errors?.some((e: any) => e.extensions?.code === 'UNAUTHENTICATED')) throw new SignedOut();
  if (errors?.length || !data) throw new Error(errors?.[0]?.message ?? `Probo answered ${response.status}`);
  return data;
}
const ask = <T>(api: 'connect' | 'console', query: string, variables: object = {}) =>
  send<T>(api, JSON.stringify({ query, variables }), { 'Content-Type': 'application/json' });

/** Reads a list to its last page. */
async function all<T>(read: (after: string | null) => Promise<Page<T>>, first?: Page<T>): Promise<T[]> {
  let page = first ?? (await read(null));
  const nodes = page.edges.map((e) => e.node);
  while (page.pageInfo.hasNextPage) {
    page = await read(page.pageInfo.endCursor);
    nodes.push(...page.edges.map((e) => e.node));
  }
  return nodes;
}

export async function companies(): Promise<Company[]> {
  const { viewer } = await ask<any>('connect',
    '{viewer{profiles(first:1000,filter:{states:[ACTIVE]}){edges{node{organization{id name}}}} invitingOrganizations{id name}}}');
  return [
    ...viewer.profiles.edges.map((e: any) => ({ ...e.node.organization, joined: true })),
    ...viewer.invitingOrganizations.map((o: any) => ({ ...o, joined: false })),
  ];
}

/** Probo gives access to a company only after the person opens it in this session. */
async function open(id: string): Promise<void> {
  const { assumeOrganizationSession } = await ask<any>('connect',
    'mutation($i:AssumeOrganizationSessionInput!){assumeOrganizationSession(input:$i){result{__typename}}}',
    { i: { organizationId: id, continue: location.href } });
  if (assumeOrganizationSession.result.__typename !== 'OrganizationSessionCreated') throw new SignedOut();
}

const COMPANY = `query($id:ID!,$after:CursorKey){node(id:$id){... on Organization{
  context{product architecture team processes customers}
  frameworks(first:100){edges{node{id name}}}
  tasks(first:100,after:$after){pageInfo{hasNextPage endCursor} edges{node{name state deadline}}}}}}`;
const DOCUMENTS = `query($id:ID!,$after:CursorKey){node(id:$id){... on Organization{
  documents(first:100,after:$after,filter:{status:[ACTIVE]}){pageInfo{hasNextPage endCursor} edges{node{
    currentPublishedMajor history(first:1){edges{node{versions{status}}}}}}}}}}`;
const CONTROLS = `query($id:ID!,$after:CursorKey){node(id:$id){... on Framework{
  controls(first:100,after:$after){pageInfo{hasNextPage endCursor} edges{node{internalControls(first:1){totalCount}}}}}}}`;

/** Never published, or changed after the last time. The newest revision then belongs to no published version. */
const waits = (d: any): boolean => {
  const newest = d.history.edges[0]?.node;
  if (!newest) return d.currentPublishedMajor === null;
  return !newest.versions?.some((v: any) => v.status === 'PUBLISHED');
};

/** Reads everything or fails, so that a part of the data is never shown as the whole. */
export async function read(id: string, frameworkNames: string[]): Promise<Reading> {
  await open(id);
  const company = async (after: string | null) => (await ask<any>('console', COMPANY, { id, after })).node;
  const first = await company(null);
  const ours = first.frameworks.edges.map((e: any) => e.node).find((f: any) => frameworkNames.includes(f.name));
  const [tasks, documents, controls] = await Promise.all([
    all<RawTask>(async (after) => (await company(after)).tasks, first.tasks),
    all<any>(async (after) => (await ask<any>('console', DOCUMENTS, { id, after })).node.documents),
    ours && all<any>(async (after) => (await ask<any>('console', CONTROLS, { id: ours.id, after })).node.controls),
  ]);
  return {
    context: first.context,
    framework: ours?.name ?? null,
    duties: controls ? controls.map((c: any) => ({ linked: c.internalControls.totalCount > 0 })) : null,
    tasks,
    drafts: documents.filter(waits).length,
  };
}

/** Adds our file through Probo's own import, unless the duties are already there in either language. */
export async function addDuties(id: string, file: Blob, frameworkNames: string[]): Promise<'added' | 'already-there'> {
  if ((await read(id, frameworkNames)).framework) return 'already-there';
  const form = new FormData();
  form.set('operations', JSON.stringify({
    query: 'mutation($input:ImportFrameworkInput!){importFramework(input:$input){frameworkEdge{node{id}}}}',
    variables: { input: { organizationId: id, file: null } },
  }));
  form.set('map', JSON.stringify({ 0: ['variables.input.file'] }));
  form.set('0', file, 'duties.json');
  try {
    await send('console', form, {}, 90);
    return 'added';
  } catch (problem) {
    // Probo refuses the second of two people who press at the same moment. The duties are there then.
    if (!(problem instanceof SignedOut) && (await read(id, frameworkNames)).framework) return 'already-there';
    throw problem;
  }
}
