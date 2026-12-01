import type { CollectionEntry } from 'astro:content';
import type { Domain, Topic } from '../data/curriculum';

export type TopicWithDomain = {
  topic: Topic;
  domain: Domain;
};

export const isPublishedLesson = (entry: CollectionEntry<'lessons'>): boolean =>
  entry.data.status === 'reviewed' || entry.data.status === 'available';

export const publishedLessonIds = (entries: CollectionEntry<'lessons'>[]): Set<string> =>
  new Set(entries.filter(isPublishedLesson).map((entry) => entry.id));

export const topicStatus = (topicId: string, publishedIds: ReadonlySet<string>): Topic['status'] =>
  publishedIds.has(topicId) ? 'available' : 'upcoming';

export const publishedTopics = (domains: Domain[], publishedIds: ReadonlySet<string>): TopicWithDomain[] =>
  domains.flatMap((domain) =>
    domain.subjects
      .filter((topic) => publishedIds.has(topic.id))
      .map((topic) => ({ topic, domain })),
  );
