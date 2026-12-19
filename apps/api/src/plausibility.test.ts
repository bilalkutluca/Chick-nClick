import { createMemoryStore } from './memory-store.js';
import { plausibilityContract } from './test/plausibility-contract.js';

plausibilityContract(createMemoryStore(), []);
