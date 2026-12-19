import { createMemoryStore } from './memory-store.js';
import { leaderboardContract } from './test/leaderboard-contract.js';

leaderboardContract(createMemoryStore(), []);
