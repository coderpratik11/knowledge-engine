import curriculumData from './curriculum.json';

export type Topic = {
  id: string;
  code: string;
  title: string;
  summary?: string;
  status: 'available' | 'upcoming';
  priority?: boolean;
  note?: string;
};

export type Domain = {
  id: string;
  code: string;
  title: string;
  shortTitle: string;
  description: string;
  outcome: string;
  icon: string;
  subjects: Topic[];
};

type RawTopic = Omit<Topic, 'status'> & { status: string };
type RawDomain = Omit<Domain, 'subjects'> & { subjects: RawTopic[] };

const sourceDomains = curriculumData as RawDomain[];

const parseStatus = (status: string, topicId: string): Topic['status'] => {
  if (status === 'available' || status === 'upcoming') return status;
  throw new Error(`Invalid publication status "${status}" for topic "${topicId}"`);
};

export const domains: Domain[] = sourceDomains.map((domain) => ({
  ...domain,
  subjects: domain.subjects.map((topic) => ({
    ...topic,
    status: parseStatus(topic.status, topic.id),
  })),
}));

export const totalCount = domains.reduce((sum, domain) => sum + domain.subjects.length, 0);
