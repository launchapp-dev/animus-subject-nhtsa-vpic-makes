import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-nhtsa-vpic-makes";
const VERSION = "0.1.0";
const SUBJECT_KIND = "nhtsa.vpic_make";
const DEFAULT_API_URL = "https://vpic.nhtsa.dot.gov/api/vehicles";

interface Config {
  apiUrl: string;
  offset: number;
  limit: number;
  name?: string;
  localQuery?: string;
}

interface VpicMake {
  Make_ID?: number | string;
  Make_Name?: string;
  [key: string]: unknown;
}

interface VpicVehicleType {
  MakeId?: number | string | null;
  MakeName?: string | null;
  VehicleTypeId?: number | string | null;
  VehicleTypeName?: string | null;
  [key: string]: unknown;
}

interface VpicResponse<T> {
  Count?: number;
  Message?: string;
  SearchCriteria?: string | null;
  Results?: T[];
}

interface VpicMakeDetail {
  make: VpicMake;
  vehicleTypes: VpicVehicleType[];
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readNonNegativeInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 0) return fallback;
  return value;
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("NHTSA_VPIC_API_URL"), DEFAULT_API_URL),
    offset: readNonNegativeInt(optionalEnv("NHTSA_VPIC_OFFSET"), 0),
    limit: readPositiveInt(optionalEnv("NHTSA_VPIC_LIMIT"), 100, 1000),
    name: optionalEnv("NHTSA_VPIC_NAME"),
    localQuery: optionalEnv("NHTSA_VPIC_LOCAL_QUERY"),
  };
}

function normalized(value: string | number | undefined | null, maxLength = 80): string | undefined {
  const label = String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return label ? label.slice(0, maxLength) : undefined;
}

function makeId(make: VpicMake): number | undefined {
  const raw = typeof make.Make_ID === "string" ? Number.parseInt(make.Make_ID, 10) : make.Make_ID;
  return Number.isFinite(raw) && raw !== undefined && raw > 0 ? raw : undefined;
}

function makeName(make: VpicMake): string {
  return String(make.Make_Name ?? "").trim();
}

function vehicleTypeName(vehicleType: VpicVehicleType): string {
  return String(vehicleType.VehicleTypeName ?? "").trim();
}

function vehicleTypeId(vehicleType: VpicVehicleType): number | undefined {
  const raw = typeof vehicleType.VehicleTypeId === "string" ? Number.parseInt(vehicleType.VehicleTypeId, 10) : vehicleType.VehicleTypeId;
  return Number.isFinite(raw) && raw !== undefined && raw !== null && raw > 0 ? raw : undefined;
}

function makeSubjectId(make: VpicMake | number): string {
  const id = typeof make === "number" ? make : makeId(make);
  if (!id) throw new Error("NHTSA vPIC make record is missing Make_ID");
  return `${SUBJECT_KIND}:${id}`;
}

function parseMakeSubjectId(id: string): number {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  if (!/^\d+$/.test(raw)) throw new Error(`expected id '${SUBJECT_KIND}:<make-id>', got '${id}'`);
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) throw new Error(`expected id '${SUBJECT_KIND}:<make-id>', got '${id}'`);
  return parsed;
}

function makeUrl(make: VpicMake | number): string {
  const id = typeof make === "number" ? make : makeId(make);
  if (!id) throw new Error("NHTSA vPIC make record is missing Make_ID");
  return `${DEFAULT_API_URL}/GetVehicleTypesForMakeId/${id}?format=json`;
}

function nativeStatus(_make: VpicMake): string {
  return "make";
}

function statusFromMake(_make: VpicMake): SubjectStatus {
  return "done";
}

function priorityFromMake(_make: VpicMake, vehicleTypes: VpicVehicleType[] = []): number {
  return vehicleTypes.length > 0 ? 3 : 4;
}

function labelsFromMake(make: VpicMake, vehicleTypes: VpicVehicleType[] = []): string[] {
  const labels = new Set<string>(["nhtsa", "vpic", "vehicle-make"]);
  const id = makeId(make);
  const name = normalized(makeName(make));
  if (id) labels.add(`make-id:${id}`);
  if (name) labels.add(`make:${name}`);
  if (vehicleTypes.length > 0) labels.add("has-vehicle-types");
  for (const vehicleType of vehicleTypes) {
    const type = normalized(vehicleTypeName(vehicleType));
    if (type) labels.add(`vehicle-type:${type}`);
  }
  return [...labels];
}

function subjectFromMake(make: VpicMake, vehicleTypes: VpicVehicleType[] = [], fetchedAt = new Date().toISOString()): Subject {
  const id = makeId(make);
  if (!id) throw new Error("NHTSA vPIC make record is missing Make_ID");
  const title = makeName(make) || `NHTSA make ${id}`;
  const typeNames = vehicleTypes.map(vehicleTypeName).filter(Boolean);
  const description = typeNames.length > 0 ? `NHTSA vPIC vehicle make ${title}. Vehicle types: ${typeNames.join(", ")}.` : `NHTSA vPIC vehicle make ${title}.`;
  return {
    id: makeSubjectId(id),
    kind: SUBJECT_KIND,
    title,
    description,
    status: statusFromMake(make),
    created_at: fetchedAt,
    updated_at: fetchedAt,
    labels: labelsFromMake(make, vehicleTypes),
    assignee: typeNames[0],
    url: makeUrl(id),
    native_status: nativeStatus(make),
    priority: priorityFromMake(make, vehicleTypes),
    custom: {
      make_id: id,
      make_name: title,
      vehicle_type_ids: vehicleTypes.map(vehicleTypeId).filter((value): value is number => value !== undefined),
      vehicle_type_names: typeNames,
      vehicle_types: vehicleTypes.map((vehicleType) => ({
        id: vehicleTypeId(vehicleType),
        name: vehicleTypeName(vehicleType),
      })),
      source_api: "NHTSA vPIC",
      raw_make: make,
      raw_vehicle_types: vehicleTypes,
    },
  };
}

function matchesConfiguredFilters(config: Config, make: VpicMake, vehicleTypes: VpicVehicleType[] = []): boolean {
  const id = makeId(make);
  const name = makeName(make);
  if (!id || !name) return false;
  if (config.name && !name.toLowerCase().includes(config.name.toLowerCase())) return false;
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    id,
    name,
    ...vehicleTypes.flatMap((vehicleType) => [vehicleTypeId(vehicleType), vehicleTypeName(vehicleType)]),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, make: VpicMake, vehicleTypes: VpicVehicleType[], params: SubjectListParams): boolean {
  if (!matchesConfiguredFilters(config, make, vehicleTypes)) return false;
  const subject = subjectFromMake(make, vehicleTypes);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

function listLimit(params: SubjectListParams, fallback: number): number {
  const value = params.limit;
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(Math.trunc(value), fallback);
}

class NhtsaVpicMakesClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries({ format: "json", ...query })) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`NHTSA vPIC API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async listAllMakes(): Promise<VpicMake[]> {
    const response = await this.requestJson<VpicResponse<VpicMake>>("/GetAllMakes");
    return response.Results ?? [];
  }

  async getVehicleTypes(makeIdValue: number): Promise<VpicVehicleType[]> {
    const response = await this.requestJson<VpicResponse<VpicVehicleType>>(`/GetVehicleTypesForMakeId/${makeIdValue}`);
    return response.Results ?? [];
  }

  async get(makeIdValue: number): Promise<VpicMakeDetail> {
    const [makes, vehicleTypes] = await Promise.all([this.listAllMakes(), this.getVehicleTypes(makeIdValue)]);
    const make = makes.find((candidate) => makeId(candidate) === makeIdValue);
    if (!make) throw new Error(`NHTSA vPIC make not found: ${makeIdValue}`);
    return { make, vehicleTypes };
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: NhtsaVpicMakesClient; config: Config } | null = null;
  const runtime = (): { client: NhtsaVpicMakesClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new NhtsaVpicMakesClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const limit = listLimit(params, config.limit);
      const makes = await client.listAllMakes();
      const filtered = makes.filter((make) => matchesFilters(config, make, [], params));
      const page = filtered.slice(config.offset, config.offset + limit);
      return {
        subjects: page.map((make) => subjectFromMake(make)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client } = runtime();
      const detail = await client.get(parseMakeSubjectId(params.id));
      return subjectFromMake(detail.make, detail.vehicleTypes);
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["make"],
        status_dispatch_hints: [{ native_status: "make", status: "done" }],
        custom_fields: [
          "make_id",
          "make_name",
          "vehicle_type_ids",
          "vehicle_type_names",
          "vehicle_types",
          "source_api",
          "raw_make",
          "raw_vehicle_types",
        ],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.get(440);
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  NhtsaVpicMakesClient,
  labelsFromMake,
  listLimit,
  makeId,
  makeName,
  makeSubjectId,
  makeUrl,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseMakeSubjectId,
  priorityFromMake,
  statusFromMake,
  subjectFromMake,
  vehicleTypeId,
  vehicleTypeName,
};

export type { Config, VpicMake, VpicMakeDetail, VpicVehicleType };

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "NHTSA vPIC vehicle makes subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "NHTSA_VPIC_API_URL", description: `Optional NHTSA vPIC Vehicles API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "NHTSA_VPIC_OFFSET", description: "Optional local make list offset. Defaults to 0.", required: false },
    { name: "NHTSA_VPIC_LIMIT", description: "Optional maximum make count from 1 to 1000. Defaults to 100.", required: false },
    { name: "NHTSA_VPIC_NAME", description: "Optional local make name filter applied after fetch, such as Aston.", required: false },
    { name: "NHTSA_VPIC_LOCAL_QUERY", description: "Optional local text query applied to make IDs, make names, and fetched vehicle type names.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
