# Independent reviewer · GPT 6.2 Sol · High

Start in a fresh Codex session with the supplied review materials. Read the frozen BREATH-01 card, candidate diff and source, and controller evidence as read-only inputs. Verify the candidate’s SHA-256 matches the report and that the diff is against the recorded base. Derive your own checks from the contract before using any supplied case list.

Try to disprove acceptance with small counterexamples at rounding boundaries and invalid inputs. Return the reviewed fingerprint, checks performed, reproducible findings with file and line references, and a recommendation to accept or request changes. Distinguish confirmed findings from anything you could not verify.
