// The line above every screen drawn from made-up data (local, test and staging only: madeUpAllowed()).
import { Notice } from "@tonightly/ui-web";

export function ExampleData() {
  return (
    <div data-testid="example-data">
      <Notice tone="warning">Example data. These places, prices and numbers are made up.</Notice>
    </div>
  );
}
