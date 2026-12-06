import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as ProjectEnvironmentService from "./ProjectEnvironmentService.ts";

/** Every project loads its environment, and nothing waits for approval. */
export const layerApproved = () =>
  Layer.succeed(
    ProjectEnvironmentService.ProjectEnvironmentService,
    ProjectEnvironmentService.ProjectEnvironmentService.of({
      status: () =>
        Effect.succeed({ envrc: null, pending: "none", approvedContent: null, enabled: true }),
      approve: () => Effect.succeed({ approved: true }),
      prepare: () => Effect.succeed(true),
      enabled: () => Effect.succeed(true),
    }),
  );
