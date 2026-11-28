// The exam the AWS section follows: domains, tasks and paraphrased skills.
import { z } from 'astro/zod';
import data from '../content/aws-exam.json';

const text = z.string().trim().min(1);

export const examSchema = z
  .strictObject({
    code: text,
    guideUrl: z.url(),
    domains: z
      .array(
        z.strictObject({
          id: z.int().min(1),
          name: text,
          /** Percentage of the exam. */
          weight: z.int().min(1),
          tasks: z
            .array(
              z.strictObject({
                id: text,
                title: text,
                skills: z.array(z.strictObject({ id: text, text })).min(1),
              }),
            )
            .min(1),
        }),
      )
      .min(1),
    /** Services the exam guide lists as in scope. */
    services: z.array(text).min(1),
  })
  .superRefine(({ domains }, context) => {
    const fail = (message: string) => context.addIssue({ code: 'custom', message });
    const weight = domains.reduce((sum, domain) => sum + domain.weight, 0);
    if (weight !== 100) fail(`The weights add up to ${weight}, not 100`);

    const seen = new Set<string>();
    const claim = (id: string, parent: string) => {
      if (!id.startsWith(`${parent}.`)) fail(`"${id}" does not belong to "${parent}"`);
      if (seen.has(id)) fail(`"${id}" appears twice`);
      seen.add(id);
    };
    for (const domain of domains) {
      for (const task of domain.tasks) {
        claim(task.id, String(domain.id));
        for (const skill of task.skills) claim(skill.id, task.id);
      }
    }
  });

export type AwsExam = z.infer<typeof examSchema>;

export const AWS_EXAM: AwsExam = examSchema.parse(data);
