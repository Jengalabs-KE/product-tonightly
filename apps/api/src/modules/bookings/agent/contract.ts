/**
 * The pb5 contract lives in `packages/contracts/src/tilly-bookings.ts`. The package exports only its
 * index, which belongs to the integrator, so the API reads the file by path until `index.ts` exports it
 * (README). Then this file becomes `export ... from "@tonightly/contracts"`.
 */
export * from "../../../../../../packages/contracts/src/tilly-bookings";
