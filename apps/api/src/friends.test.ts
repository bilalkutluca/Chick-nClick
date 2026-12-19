import { createMemoryStore } from './memory-store.js';
import { friendsContract } from './test/friends-contract.js';

friendsContract(createMemoryStore(), []);
