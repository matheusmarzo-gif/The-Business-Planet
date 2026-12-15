import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canRunForMayor,
  canVoteForMayor,
  canVoteForMunicipalLaw,
  getMunicipalElectionCycle,
  getMunicipalMandateStartYear,
  isMunicipalityAccountId,
  isMunicipalLawProposalApproved,
  selectMunicipalElectionWinner,
} from './municipality.js';

test('distinguishes municipal account IDs from personal user IDs', () => {
  assert.equal(isMunicipalityAccountId('municipality:dce0edf9-18db-459b-97dd-961fd9f62326'), true);
  assert.equal(isMunicipalityAccountId('dce0edf9-18db-459b-97dd-961fd9f62326'), false);
});

test('synchronizes four-year mandates and election phases to year 1100', () => {
  assert.deepEqual(getMunicipalElectionCycle(1100), {
    mandateStartYear: 1100,
    mandateYear: 1,
    phase: 'mandate',
  });
  assert.deepEqual(getMunicipalElectionCycle(1101), {
    mandateStartYear: 1100,
    mandateYear: 2,
    phase: 'candidacy',
  });
  assert.deepEqual(getMunicipalElectionCycle(1102), {
    mandateStartYear: 1100,
    mandateYear: 3,
    phase: 'candidacy',
  });
  assert.deepEqual(getMunicipalElectionCycle(1103), {
    mandateStartYear: 1100,
    mandateYear: 4,
    phase: 'voting',
  });
  assert.equal(getMunicipalMandateStartYear(1104), 1104);
});

test('uses the requested city-patrimony thresholds and Master candidacy exception', () => {
  assert.equal(canRunForMayor(25, 100, false), true);
  assert.equal(canRunForMayor(24.99, 100, false), false);
  assert.equal(canRunForMayor(0, 0, true), true);
  assert.equal(canVoteForMayor(10, 100), true);
  assert.equal(canVoteForMayor(9.99, 100), false);
  assert.equal(canVoteForMayor(10, 0), false);
});

test('allows municipal law voting from a city-patrimony share of at least 10 percent', () => {
  assert.equal(canVoteForMunicipalLaw(10, 100), true);
  assert.equal(canVoteForMunicipalLaw(9.99, 100), false);
  assert.equal(canVoteForMunicipalLaw(10, 0), false);
});

test('approves municipal law proposals on favorable majority and ties', () => {
  assert.equal(isMunicipalLawProposalApproved(2, 2), true);
  assert.equal(isMunicipalLawProposalApproved(3, 2), true);
  assert.equal(isMunicipalLawProposalApproved(1, 2), false);
});

test('elects the candidate with the most votes and breaks ties by registration order', () => {
  const candidates = [
    { candidateUserId: 'later', votes: 5, registeredOrder: '9007199254740993' },
    { candidateUserId: 'winner', votes: 6, registeredOrder: '3' },
    { candidateUserId: 'earlier', votes: 5, registeredOrder: '9007199254740992' },
  ];

  assert.equal(selectMunicipalElectionWinner(candidates)?.candidateUserId, 'winner');
  assert.equal(
    selectMunicipalElectionWinner(candidates.filter((candidate) => candidate.votes === 5))
      ?.candidateUserId,
    'earlier',
  );
  assert.equal(selectMunicipalElectionWinner([]), null);
});
