import { describe, expect, it } from "vitest";
import {
  labelsFromMake,
  makeId,
  makeName,
  makeSubjectId,
  makeUrl,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseMakeSubjectId,
  priorityFromMake,
  subjectFromMake,
  vehicleTypeId,
  vehicleTypeName,
  type Config,
  type VpicMake,
  type VpicVehicleType,
} from "./index";

const config: Config = {
  apiUrl: "https://vpic.nhtsa.dot.gov/api/vehicles",
  offset: 0,
  limit: 100,
};

const astonMartin: VpicMake = {
  Make_ID: 440,
  Make_Name: "ASTON MARTIN",
};

const vehicleTypes: VpicVehicleType[] = [
  {
    MakeId: null,
    MakeName: null,
    VehicleTypeId: 2,
    VehicleTypeName: "Passenger Car",
  },
  {
    MakeId: null,
    MakeName: null,
    VehicleTypeId: 7,
    VehicleTypeName: "Multipurpose Passenger Vehicle (MPV)",
  },
];

describe("NHTSA vPIC make helpers", () => {
  it("builds ids", () => {
    expect(makeId(astonMartin)).toBe(440);
    expect(makeName(astonMartin)).toBe("ASTON MARTIN");
    expect(makeSubjectId(astonMartin)).toBe("nhtsa.vpic_make:440");
    expect(makeSubjectId(440)).toBe("nhtsa.vpic_make:440");
    expect(parseMakeSubjectId("nhtsa.vpic_make:440")).toBe(440);
    expect(parseMakeSubjectId("440")).toBe(440);
    expect(() => parseMakeSubjectId("nhtsa.vpic_make:not-valid")).toThrow(/expected id/);
  });

  it("maps records to subjects", () => {
    const subject = subjectFromMake(astonMartin, vehicleTypes, "2026-05-30T18:45:00Z");
    expect(subject.id).toBe("nhtsa.vpic_make:440");
    expect(subject.kind).toBe("nhtsa.vpic_make");
    expect(subject.title).toBe("ASTON MARTIN");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("make");
    expect(subject.assignee).toBe("Passenger Car");
    expect(subject.priority).toBe(3);
    expect(subject.created_at).toBe("2026-05-30T18:45:00Z");
    expect(subject.url).toBe("https://vpic.nhtsa.dot.gov/api/vehicles/GetVehicleTypesForMakeId/440?format=json");
    expect(subject.custom?.make_id).toBe(440);
    expect(subject.custom?.vehicle_type_names).toEqual(["Passenger Car", "Multipurpose Passenger Vehicle (MPV)"]);
  });

  it("extracts vehicle type state", () => {
    expect(vehicleTypeId(vehicleTypes[0]!)).toBe(2);
    expect(vehicleTypeName(vehicleTypes[0]!)).toBe("Passenger Car");
    expect(makeUrl(astonMartin)).toBe("https://vpic.nhtsa.dot.gov/api/vehicles/GetVehicleTypesForMakeId/440?format=json");
    expect(nativeStatus(astonMartin)).toBe("make");
    expect(priorityFromMake(astonMartin, vehicleTypes)).toBe(3);
    expect(priorityFromMake(astonMartin)).toBe(4);
  });

  it("labels and filters records", () => {
    expect(labelsFromMake(astonMartin, vehicleTypes)).toEqual([
      "nhtsa",
      "vpic",
      "vehicle-make",
      "make-id:440",
      "make:aston-martin",
      "has-vehicle-types",
      "vehicle-type:passenger-car",
      "vehicle-type:multipurpose-passenger-vehicle-mpv",
    ]);
    expect(matchesConfiguredFilters({ ...config, name: "aston" }, astonMartin)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, name: "ford" }, astonMartin)).toBe(false);
    expect(matchesConfiguredFilters({ ...config, localQuery: "440" }, astonMartin)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "passenger" }, astonMartin, vehicleTypes)).toBe(true);
    expect(matchesFilters(config, astonMartin, vehicleTypes, { labels_all: ["nhtsa", "has-vehicle-types"] })).toBe(true);
    expect(matchesFilters(config, astonMartin, vehicleTypes, { labels_any: ["make:ford", "make:aston-martin"] })).toBe(true);
    expect(matchesFilters(config, astonMartin, vehicleTypes, { assignee: ["Passenger Car"] })).toBe(true);
  });
});
