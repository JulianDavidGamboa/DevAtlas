import { describe, expect, it } from 'vitest';
import { SYNTHETIC_EXAM } from '../tests/aws-fixtures';
import { AWS_EXAM, examSchema } from './aws-exam';

const changed = (change: (exam: typeof SYNTHETIC_EXAM) => void) => {
  const exam = structuredClone(SYNTHETIC_EXAM);
  change(exam);

  return examSchema.safeParse(exam).success;
};

describe('examSchema', () => {
  it('accepts a consistent exam', () => {
    expect(examSchema.safeParse(SYNTHETIC_EXAM).success).toBe(true);
  });

  it('rejects weights that do not add up to 100', () => {
    expect(changed((exam) => (exam.domains[0]!.weight = 50))).toBe(false);
  });

  it('rejects a task numbered outside its domain', () => {
    expect(changed((exam) => (exam.domains[0]!.tasks[0]!.id = '2.9'))).toBe(false);
  });

  it('rejects a skill numbered outside its task', () => {
    expect(changed((exam) => (exam.domains[0]!.tasks[0]!.skills[0]!.id = '1.2.9'))).toBe(false);
  });

  it('rejects a repeated skill', () => {
    expect(changed((exam) => (exam.domains[0]!.tasks[0]!.skills[1]!.id = '1.1.1'))).toBe(false);
  });
});

// Structure only: the wording belongs to the data file.
describe('the exam of the site', () => {
  it('numbers domains, tasks and skills without gaps', () => {
    AWS_EXAM.domains.forEach((domain, d) => {
      expect(domain.id).toBe(d + 1);
      domain.tasks.forEach((task, t) => {
        expect(task.id).toBe(`${domain.id}.${t + 1}`);
        expect(task.skills.map((skill) => skill.id)).toEqual(
          task.skills.map((_skill, s) => `${task.id}.${s + 1}`),
        );
      });
    });
  });

  it('links the official guide', () => {
    expect(new URL(AWS_EXAM.guideUrl).hostname).toBe('docs.aws.amazon.com');
  });
});
