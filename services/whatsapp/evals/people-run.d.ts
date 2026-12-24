import type { Session } from '../src/people/types.js';
import { type ChatCase, type Step } from './people-cases.js';
export interface ChatResult {
    id: string;
    lang: string;
    pass: boolean;
    step: Step;
    expectedStep: Step;
    problems: string[];
}
export declare function stepOf(s: Session | undefined): Step;
export declare function runChat(c: ChatCase): Promise<ChatResult>;
export interface EvalReport {
    total: number;
    passed: number;
    byLang: Record<string, {
        total: number;
        passed: number;
    }>;
    results: ChatResult[];
}
export declare function runPeopleEvals(cases?: ChatCase[]): Promise<EvalReport>;
