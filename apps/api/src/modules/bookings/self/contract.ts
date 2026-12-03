/**
 * The G4 contract lives in `packages/contracts/src/bookings.ts`. The package exports only its index,
 * which belongs to the integrator, so the API reads the file by path until `index.ts` exports it
 * (README, "Hand-over to the integrator"). Then this file becomes `export ... from "@tonightly/contracts"`.
 */
export * from "../../../../../../packages/contracts/src/bookings";
