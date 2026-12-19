import { createMemoryStore } from './memory-store.js';
import { accountLogoutContract } from './test/account-logout-contract.js';

accountLogoutContract(createMemoryStore(), []);
