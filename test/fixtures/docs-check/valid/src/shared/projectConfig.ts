const nested = z.object({
  notTopLevel: z.string(),
});

export const projectConfigSchema = z.object({
  project: z.object({ name: z.string() }),
  monitoring: z
    .object({
      intervalSeconds: z.number(),
    })
    .default({ intervalSeconds: 10 }),
});
