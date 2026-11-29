# Governance

## Who maintains this

This specification is maintained by **Factorial GmbH**, who also build two of its
implementations. It is a vendor-led specification with a public target, not the
output of a neutral standards body, and it does not claim to be one.

We say this plainly because the alternative (implying neutrality we do not have)
would be worse for everyone relying on the document. What we offer instead is:
rules stated independently of any implementation, reasoning recorded in the open,
and identifiers that never change so the document can be cited.

## How decisions are made

The specification maintainer writes the rules and rulings, and the maintainer of
each implementation Factorial builds approves the rulings (see Approval). There is
no committee and no vote.

What constrains a maintainer is the record: a change to what implementations must
do is accompanied by a **ruling**, a short statement of what was decided and why,
carried in the specification itself and referenced from the rules it affects. A
rule that changes without a ruling is a defect in our process, and pointing that
out is a legitimate issue to file.

A ruling is history and is never rewritten. Changing what an earlier ruling decided
takes a new ruling that supersedes it; the earlier ruling only gains a
`supersededBy` pointing to it.

## Approval

Factorial builds two implementations of this specification. Every new ruling is
approved by the maintainer of each, as listed in [`APPROVERS.yml`](APPROVERS.yml),
before it is merged:

- each maintainer approves the pull request that adds the ruling, on its latest
  commit (the author of the pull request counts as approving it);
- the ruling's `approvals` list records who approved and when.

The validator checks the list, and the `approvals` check checks it against the
pull request's reviews. The same two approvals are needed for any change to these
approval rules themselves: `APPROVERS.yml`, this file, `CODEOWNERS`, the ruling
schema, and the scripts and workflow that check them.

An approval means: *this rule is right for every language FlowDrop is implemented
in, and my implementation can adopt it.* The effort of adopting it is not a reason
to withhold approval (DR-20 in [`drafting.md`](drafting.md)). The approving
maintainer opens a tracking issue in their own implementation's tracker, with a
planned date. That plan lives there, not here: this repository records who agreed,
never how far an implementation has got.

A ruling without both approvals is not merged. What happens when the maintainers
keep disagreeing has not been decided yet.

Editorial changes, which require exactly what was required before, need no
approval beyond the usual review.

## Releases

A version is released through a pull request labelled `release` that changes the
version where the README and the site state it. Each maintainer in `APPROVERS.yml`
approves that pull request on its latest commit, and the version is tagged on the
commit it merges as.

Before approving, each maintainer runs the specification's fixtures against their
implementation. Deviations go into the implementation's tracking issue and then its
next release notes; a deviation is also worth an issue here, since it may mean the
rule is wrong. The fixtures cover a part of the rules, so an approval says the
maintainer has checked, not that the implementation conforms.

Neither approval makes this specification neutral. Both maintainers work at
Factorial, and the specification stays vendor-led, as described above.

## What this means for contributors

- **Editorial contributions** (clarity, typos, examples, broken links) are
  reviewed on their merits and usually merged.
- **Normative proposals** (changes to what an implementation must do) may be
  declined, and may be declined without a lengthy justification. Open an issue
  before writing one, so the discussion happens before the work.
- **Reports that a rule is wrong** are the most valuable contribution here and are
  always worth filing, whether or not you propose a fix.

## Implementations

Any implementation may aim at this specification. Doing so grants no rights in the
FlowDrop trademark and creates no relationship with Factorial GmbH. This
repository does not track, endorse, or rank implementations. `APPROVERS.yml` names
Factorial's two implementations only to say whose approval a ruling needs.
