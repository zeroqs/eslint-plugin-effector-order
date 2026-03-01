import { createRuleTester } from "eslint-vitest-rule-tester";
import typescriptParser from "@typescript-eslint/parser";
import { describe, it } from "vitest";
import dedent from "dedent";

import rule from "../../rules/keep-units-order";

const DEFAULT_CONFIG = {
  order: ["domain", "events", "effects", "stores", "computed"],
  emptyLinesBetweenGroups: 1,
};

describe("keep-units-order", () => {
  let { invalid, valid } = createRuleTester({
    name: "effector-order/keep-units-order",
    parser: typescriptParser,
    rule,
  });

  describe("edge cases", () => {
    it("ignores non-CallExpression declarations", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'

          const someValue = 42
          const anotherValue = 'string'
          export const myEvent = createEvent()
        `,
      });
    });

    it("ignores CallExpressions not from effector packages", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'
          import { someFunction } from 'other-package'

          const result = someFunction()
          export const myEvent = createEvent()
        `,
      });
    });

    it("ignores imported functions not in groups", async () => {
      await valid({
        code: dedent`
          import { createEvent, sample } from 'effector'

          export const myEvent = createEvent()
          const result = sample({ source: myEvent, target: myEvent })
        `,
      });
    });

    it("ignores MemberExpression with non-Identifier object", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          const getDomain = () => createDomain()
          const myEvent = getDomain().createEvent()
        `,
      });
    });

    it("ignores MemberExpression with non-Identifier property", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()
          const methodName = 'createEvent'
          const myEvent = usersDomain[methodName]()
        `,
      });
    });

    it("ignores MemberExpression when object is not a known domain", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          const unknownObject = { createEvent: () => {} }
          const myEvent = unknownObject.createEvent()
        `,
      });
    });

    it("ignores domain method calls with unknown factory name", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()
          const result = usersDomain.unknownMethod()
        `,
      });
    });

    it("handles file with no effector units", async () => {
      await valid({
        code: dedent`
          const a = 1
          const b = 2
        `,
      });
    });

    it("handles units with types not in order config", async () => {
      await valid({
        code: dedent`
          import { createEvent, createStore } from 'effector'

          export const myEvent = createEvent()
          export const $myStore = createStore(null)
        `,
      });
    });

    it("handles non-exported const declarations", async () => {
      await valid({
        code: dedent`
          import { createDomain, createEvent } from 'effector'

          const usersDomain = createDomain()
          const submittedForm = createEvent()
        `,
      });
    });

    it("fixes non-exported const declarations", async () => {
      await invalid({
        output: dedent`
          import { createEvent, createStore } from 'effector'

          const myEvent = createEvent()

          const $myStore = createStore(null)
        `,
        code: dedent`
          import { createEvent, createStore } from 'effector'

          const $myStore = createStore(null)

          const myEvent = createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("handles multiple units of same type maintaining original order", async () => {
      await invalid({
        output: dedent`
          import { createEvent, createStore } from 'effector'

          export const event1 = createEvent()
          export const event2 = createEvent()

          export const $store1 = createStore(null)
          export const $store2 = createStore(null)
        `,
        code: dedent`
          import { createEvent, createStore } from 'effector'

          export const $store1 = createStore(null)
          export const $store2 = createStore(null)

          export const event1 = createEvent()
          export const event2 = createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("handles MemberExpression with computed property access", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()
          const method = 'createEvent' as const
          const myEvent = usersDomain[method]()
        `,
      });
    });

    it("handles CallExpression with non-Identifier and non-MemberExpression callee", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'

          const getEvent = () => createEvent
          const myEvent = getEvent()()
        `,
      });
    });

    it("handles default import from effector", async () => {
      await valid({
        code: dedent`
          import effector from 'effector'

          export const myEvent = effector.createEvent()
        `,
      });
    });

    it("handles namespace import from effector", async () => {
      await valid({
        code: dedent`
          import * as E from 'effector'

          export const myEvent = E.createEvent()
        `,
      });
    });

    it("handles default import with createEvent", async () => {
      await valid({
        code: dedent`
          import Effector from 'effector'

          export const myEvent = Effector.createEvent()
        `,
      });
    });

    it("handles MemberExpression with string literal property", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()
          const myEvent = usersDomain['createEvent']()
        `,
      });
    });

    it("handles CallExpression with computed property access", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()
          const method = 'createEvent'
          const myEvent = usersDomain[method]()
        `,
      });
    });

    it("handles CallExpression with non-standard callee types", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'

          const createEventWrapper = () => createEvent
          const myEvent = (createEventWrapper())()
        `,
      });
    });

    it("handles MemberExpression with computed property name", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()
          const method = 'createEvent'
          const myEvent = usersDomain[method]()
        `,
      });
    });

    it("handles CallExpression where callee is neither Identifier nor MemberExpression", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'

          const getFn = () => createEvent
          const myEvent = (getFn())()
        `,
      });
    });

    it("handles single package name (not array) in extractImportedFrom", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'

          export const myEvent = createEvent()
        `,
      });
    });

    it("handles units with custom types not in default order config", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'

          export const myEvent = createEvent()
        `,
      });
    });

    it("handles units with types not in custom order config", async () => {
      await valid({
        code: dedent`
          import { createEvent, createStore } from 'effector'

          export const myEvent = createEvent()
          export const $myStore = createStore(null)
        `,
        options: [
          {
            order: ["domain", "events"],
          },
        ],
      });
    });

    it("handles single package name string in extractImportedFrom", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'

          export const myEvent = createEvent()
        `,
        options: [
          {
            packages: "effector",
          },
        ],
      });
    });
  });

  describe("default order", () => {
    it("accepts correct order: domain, events, effects, stores, computed", async () => {
      await valid({
        code: dedent`
          import { createDomain, createEvent, createEffect, createStore, combine } from 'effector'
          import { or } from 'patronum'

          export const usersDomain = createDomain()

          export const submittedForm = usersDomain.createEvent()

          export const getUserInfoFx = usersDomain.createEffect()

          export const $currentUser = usersDomain.createStore(null)

          export const $createUser = combine({
            formPending: getUserInfoFx.pending
          })
        `,
        options: [DEFAULT_CONFIG],
      });
    });

    it("reports error when order is incorrect", async () => {
      await invalid({
        output: dedent`
          import { createDomain, createEvent, createStore } from 'effector'

          export const usersDomain = createDomain()

          export const submittedForm = createEvent()

          export const $currentUser = createStore(null)
        `,
        code: dedent`
          import { createDomain, createEvent, createStore } from 'effector'

          export const usersDomain = createDomain()

          export const $currentUser = createStore(null)

          export const submittedForm = createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
        options: [DEFAULT_CONFIG],
      });
    });
  });

  describe("domain units", () => {
    it("accepts domain at the beginning", async () => {
      await valid({
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()
        `,
      });
    });
  });

  describe("events", () => {
    it("accepts events created via domain", async () => {
      await valid({
        code: dedent`
          import { createDomain, createEvent } from 'effector'

          export const usersDomain = createDomain()

          export const submittedForm = usersDomain.createEvent()
          export const navigateToUsersList = usersDomain.createEvent()
        `,
      });
    });

    it("accepts events created directly", async () => {
      await valid({
        code: dedent`
          import { createEvent } from 'effector'

          export const submittedForm = createEvent()
          export const navigateToUsersList = createEvent()
        `,
      });
    });
  });

  describe("effects", () => {
    it("accepts effects created via domain", async () => {
      await valid({
        code: dedent`
          import { createDomain, createEffect } from 'effector'

          export const usersDomain = createDomain()

          export const getUserInfoFx = usersDomain.createEffect()
          export const addOrUpdateUserFx = usersDomain.createEffect()
        `,
      });
    });

    it("accepts effects created directly", async () => {
      await valid({
        code: dedent`
          import { createEffect } from 'effector'

          export const getUserInfoFx = createEffect()
          export const addOrUpdateUserFx = createEffect()
        `,
      });
    });
  });

  describe("stores", () => {
    it("accepts stores created via domain", async () => {
      await valid({
        code: dedent`
          import { createDomain, createStore } from 'effector'

          export const usersDomain = createDomain()

          export const $currentUser = usersDomain.createStore(null)
          export const $submittedForm = usersDomain.createStore(null)
        `,
      });
    });

    it("accepts stores created directly", async () => {
      await valid({
        code: dedent`
          import { createStore } from 'effector'

          export const $currentUser = createStore(null)
          export const $submittedForm = createStore(null)
        `,
      });
    });
  });

  describe("computed stores", () => {
    it("accepts computed stores using combine", async () => {
      await valid({
        code: dedent`
          import { createStore, combine } from 'effector'

          export const $currentUser = createStore(null)

          export const $createUser = combine({
            formPending: false
          })
        `,
      });
    });

    it("accepts computed stores using or from patronum", async () => {
      await valid({
        code: dedent`
          import { createStore } from 'effector'
          import { or } from 'patronum'

          export const $currentUser = createStore(null)

          export const $reportIsLoading = or($currentUser, false)
        `,
      });
    });
  });

  describe("full example", () => {
    it("accepts correct order with all unit types", async () => {
      await valid({
        code: dedent`
          import { combine, createDomain, createEffect, createEvent, createStore } from 'effector'
          import { or } from 'patronum'

          export const usersDomain = createDomain()

          export const submittedForm = usersDomain.createEvent()
          export const navigateToUsersList = usersDomain.createEvent()

          export const getUserInfoFx = usersDomain.createEffect()
          export const addOrUpdateUserFx = usersDomain.createEffect()

          export const $currentUser = usersDomain.createStore(null)
          export const $submittedForm = usersDomain.createStore(null)

          export const $reportIsLoading = or($currentUser, false)
          export const $createUser = combine({
            formPending: getUserInfoFx.pending
          })
        `,
      });
    });

    it("fixes incorrect order with all unit types", async () => {
      await invalid({
        output: dedent`
          import { combine, createDomain, createEffect, createEvent, createStore } from 'effector'
          import { or } from 'patronum'

          export const usersDomain = createDomain()

          export const submittedForm = usersDomain.createEvent()

          export const getUserInfoFx = usersDomain.createEffect()

          export const $currentUser = usersDomain.createStore(null)

          export const $reportIsLoading = or($currentUser, false)
        `,
        code: dedent`
          import { combine, createDomain, createEffect, createEvent, createStore } from 'effector'
          import { or } from 'patronum'

          export const usersDomain = createDomain()

          export const $currentUser = usersDomain.createStore(null)

          export const submittedForm = usersDomain.createEvent()

          export const getUserInfoFx = usersDomain.createEffect()

          export const $reportIsLoading = or($currentUser, false)
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });
  });

  describe("custom configuration", () => {
    it("accepts custom order configuration", async () => {
      await valid({
        code: dedent`
          import { createStore, createEvent } from 'effector'

          export const $myStore = createStore(null)
          export const myEvent = createEvent()
        `,
        options: [
          {
            order: ["stores", "events"],
          },
        ],
      });
    });

    it("reports error with custom order", async () => {
      await invalid({
        output: dedent`
          import { createStore, createEvent } from 'effector'

          export const $myStore = createStore(null)

          export const myEvent = createEvent()
        `,
        code: dedent`
          import { createStore, createEvent } from 'effector'

          export const myEvent = createEvent()
          export const $myStore = createStore(null)
        `,
        options: [
          {
            order: ["stores", "events"],
          },
        ],
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("handles custom factories", async () => {
      await invalid({
        options: [
          {
            customFactories: {
              makeEvent: "events",
              makeStore: "stores",
            },
            order: ["events", "stores"],
          },
        ],
        output: dedent`
          import { makeStore, makeEvent } from 'effector'

          export const myEvent = makeEvent()

          export const $myStore = makeStore(null)
        `,
        code: dedent`
          import { makeStore, makeEvent } from 'effector'

          export const $myStore = makeStore(null)
          export const myEvent = makeEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("handles custom groups configuration", async () => {
      await valid({
        options: [
          {
            groups: {
              effects: { factories: ["createEffect", "createCustomEffect"] },
              events: { factories: ["createEvent", "createCustomEvent"] },
            },
            order: ["events", "effects"],
          },
        ],
        code: dedent`
          import { createEvent, createEffect } from 'effector'

          export const myEvent = createEvent()
          export const myEffect = createEffect()
        `,
      });
    });
  });

  describe("empty lines between groups", () => {
    it("adds empty lines between groups with emptyLinesBetweenGroups: 1", async () => {
      await invalid({
        output: dedent`
          import { createStore, createEvent } from 'effector'

          export const myEvent = createEvent()

          export const $myStore = createStore(null)
        `,
        code: dedent`
          import { createStore, createEvent } from 'effector'

          export const $myStore = createStore(null)
          export const myEvent = createEvent()
        `,
        options: [
          {
            order: ["events", "stores"],
            emptyLinesBetweenGroups: 1,
          },
        ],
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("adds multiple empty lines with emptyLinesBetweenGroups: 2", async () => {
      await invalid({
        output: dedent`
          import { createStore, createEvent } from 'effector'

          export const myEvent = createEvent()


          export const $myStore = createStore(null)
        `,
        code: dedent`
          import { createStore, createEvent } from 'effector'

          export const $myStore = createStore(null)
          export const myEvent = createEvent()
        `,
        options: [
          {
            order: ["events", "stores"],
            emptyLinesBetweenGroups: 2,
          },
        ],
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("does not add empty lines with emptyLinesBetweenGroups: 0", async () => {
      await invalid({
        output: dedent`
          import { createStore, createEvent } from 'effector'

          export const myEvent = createEvent()
          export const $myStore = createStore(null)
        `,
        code: dedent`
          import { createStore, createEvent } from 'effector'

          export const $myStore = createStore(null)
          export const myEvent = createEvent()
        `,
        options: [
          {
            order: ["events", "stores"],
            emptyLinesBetweenGroups: 0,
          },
        ],
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });
  });

  describe("domain methods detection", () => {
    it("detects domain.createEvent() and domain.createStore()", async () => {
      await invalid({
        output: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()

          export const userEvent = usersDomain.createEvent()

          export const $userStore = usersDomain.createStore(null)
        `,
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()

          export const $userStore = usersDomain.createStore(null)
          export const userEvent = usersDomain.createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("detects domain.createEffect()", async () => {
      await invalid({
        output: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()

          export const userEvent = usersDomain.createEvent()

          export const getUserFx = usersDomain.createEffect()
        `,
        code: dedent`
          import { createDomain } from 'effector'

          export const usersDomain = createDomain()

          export const getUserFx = usersDomain.createEffect()
          export const userEvent = usersDomain.createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("sorts domain before units that use it, even if domain is declared later", async () => {
      await invalid({
        output: dedent`
          import { combine, createDomain, createEffect, createEvent, createStore } from 'effector'

          export const historyTabDomain = createDomain()

          export const startInterval = historyTabDomain.createEvent()
          export const getRequestStatus = historyTabDomain.createEvent()
          export const cleanupInterval = historyTabDomain.createEvent()
          export const saveInterval = historyTabDomain.createEvent()
          export const downloadDocument = historyTabDomain.createEvent()
          export const getHistory = historyTabDomain.createEvent()

          export const downloadDocumentFx = historyTabDomain.createEffect()
          export const getRequestStatusFx = historyTabDomain.createEffect()
          export const getHistoryFx = historyTabDomain.createEffect()

          export const $interval = historyTabDomain.createStore(null)
          export const $updatingRequestIds = historyTabDomain.createStore([])
          export const $downloadingRequestIds = historyTabDomain.createStore([])

          export const $historyTab = combine({
            updatingRequestIds: $updatingRequestIds,
          })
        `,
        code: dedent`
          import { combine, createDomain, createEffect, createEvent, createStore } from 'effector'

          export const $interval = historyTabDomain.createStore(null)
          export const $updatingRequestIds = historyTabDomain.createStore([])
          export const startInterval = historyTabDomain.createEvent()
          export const historyTabDomain = createDomain()
          export const downloadDocumentFx = historyTabDomain.createEffect()
          export const getRequestStatus = historyTabDomain.createEvent()
          export const $historyTab = combine({
            updatingRequestIds: $updatingRequestIds,
          })
          export const getRequestStatusFx = historyTabDomain.createEffect()
          export const cleanupInterval = historyTabDomain.createEvent()
          export const $downloadingRequestIds = historyTabDomain.createStore([])
          export const saveInterval = historyTabDomain.createEvent()
          export const downloadDocument = historyTabDomain.createEvent()
          export const getHistoryFx = historyTabDomain.createEffect()
          export const getHistory = historyTabDomain.createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });
  });

  describe("real-world examples", () => {
    it("handles real-world example with async domain", async () => {
      await invalid({
        output: dedent`
          import { combine, createDomain, createStore } from 'effector'

          export const asyncReportsDomain = createDomain()

          export const markSingleReportAsRead = asyncReportsDomain.createEvent<string>()

          export const getAsyncListFx = asyncReportsDomain.createEffect()

          export const $asyncListError = createStore<boolean>(false)
        `,
        code: dedent`
          import { combine, createDomain, createStore } from 'effector'

          export const asyncReportsDomain = createDomain()
          export const $asyncListError = createStore<boolean>(false)
          export const markSingleReportAsRead = asyncReportsDomain.createEvent<string>()
          export const getAsyncListFx = asyncReportsDomain.createEffect()
        `,
        options: [
          {
            order: ["domain", "events", "effects", "stores"],
          },
        ],
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("handles complex example with all unit types", async () => {
      await invalid({
        output: dedent`
          import { combine, createDomain, createEffect, createEvent, createStore } from 'effector'
          import { or } from 'patronum'

          export const usersDomain = createDomain()

          export const submittedForm = usersDomain.createEvent()

          export const getUserInfoFx = usersDomain.createEffect()

          export const $currentUser = usersDomain.createStore(null)

          export const $reportIsLoading = or($currentUser, false)
          export const $createUser = combine({
            formPending: getUserInfoFx.pending
          })
        `,
        code: dedent`
          import { combine, createDomain, createEffect, createEvent, createStore } from 'effector'
          import { or } from 'patronum'

          export const usersDomain = createDomain()

          export const $currentUser = usersDomain.createStore(null)
          export const submittedForm = usersDomain.createEvent()
          export const getUserInfoFx = usersDomain.createEffect()
          export const $reportIsLoading = or($currentUser, false)
          export const $createUser = combine({
            formPending: getUserInfoFx.pending
          })
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });
  });

  describe("computed stores (combine and or)", () => {
    it("handles combine and or as computed stores", async () => {
      await invalid({
        output: dedent`
          import { createStore, combine } from 'effector'
          import { or } from 'patronum'

          export const $store1 = createStore(null)
          export const $store2 = createStore(null)

          export const $combined = combine({ store1: $store1 })
          export const $orResult = or($store1, $store2)
        `,
        code: dedent`
          import { createStore, combine } from 'effector'
          import { or } from 'patronum'

          export const $store1 = createStore(null)
          export const $combined = combine({ store1: $store1 })
          export const $store2 = createStore(null)
          export const $orResult = or($store1, $store2)
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("accepts correct order with stores before computed", async () => {
      await valid({
        code: dedent`
          import { createStore, combine } from 'effector'
          import { or } from 'patronum'

          export const $store1 = createStore(null)
          export const $store2 = createStore(null)

          export const $combined = combine({ store1: $store1 })
          export const $orResult = or($store1, $store2)
        `,
      });
    });
  });

  describe("import preservation", () => {
    it("preserves imports during auto-fix", async () => {
      await invalid({
        output: dedent`
          import { createStore, createEvent } from 'effector'
          import { someOtherImport } from 'other-package'

          export const myEvent = createEvent()

          export const $myStore = createStore(null)
        `,
        code: dedent`
          import { createStore, createEvent } from 'effector'
          import { someOtherImport } from 'other-package'

          export const $myStore = createStore(null)
          export const myEvent = createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("preserves multiple imports from different packages", async () => {
      await invalid({
        output: dedent`
          import { createStore, createEvent } from 'effector'
          import { or } from 'patronum'
          import { someUtil } from '@utils/helpers'

          export const myEvent = createEvent()

          export const $myStore = createStore(null)
        `,
        code: dedent`
          import { createStore, createEvent } from 'effector'
          import { or } from 'patronum'
          import { someUtil } from '@utils/helpers'

          export const $myStore = createStore(null)
          export const myEvent = createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });
  });

  describe("derived units", () => {
    it("handles store.map() as derived store", async () => {
      await invalid({
        output: dedent`
          import { createStore } from 'effector'

          export const $base = createStore(0)

          export const $mapped = $base.map(x => x * 2)
        `,
        code: dedent`
          import { createStore } from 'effector'

          export const $mapped = $base.map(x => x * 2)
          export const $base = createStore(0)
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("handles effect.pending as derived store", async () => {
      await invalid({
        output: dedent`
          import { createEffect, createStore } from 'effector'

          export const fetchFx = createEffect()

          export const $data = createStore(null)

          export const $loading = fetchFx.pending
        `,
        code: dedent`
          import { createEffect, createStore } from 'effector'

          export const $loading = fetchFx.pending
          export const fetchFx = createEffect()
          export const $data = createStore(null)
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("handles multiple derived stores from same base", async () => {
      await invalid({
        output: dedent`
          import { createStore } from 'effector'

          export const $base = createStore(0)

          export const $derived1 = $base.map(x => x * 2)
          export const $derived2 = $base.map(x => x + 1)
        `,
        code: dedent`
          import { createStore } from 'effector'

          export const $derived1 = $base.map(x => x * 2)
          export const $derived2 = $base.map(x => x + 1)
          export const $base = createStore(0)
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });

    it("handles chained derived stores", async () => {
      await invalid({
        output: dedent`
          import { createStore, combine } from 'effector'

          export const $base = createStore(0)

          export const $combined = combine($base, $derived, (a, b) => a + b)
          export const $derived = $base.map(x => x * 2)
        `,
        code: dedent`
          import { createStore, combine } from 'effector'

          export const $combined = combine($base, $derived, (a, b) => a + b)
          export const $derived = $base.map(x => x * 2)
          export const $base = createStore(0)
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
      });
    });
  });

  describe("destructured declarations", () => {
    it("preserves destructured factory results when reordering", async () => {
      await invalid({
        output: dedent`
          import { createDomain, createEffect, createEvent } from 'effector'

          export const myDomain = createDomain()

          export const submittedForm = myDomain.createEvent()

          export const addOrUpdateUserFx = myDomain.createEffect()

          export const {
            $currentPermissions,
            resetSelectedPermissions
          } = permissionSelectionFactory({ domain: myDomain })
        `,
        code: dedent`
          import { createDomain, createEffect, createEvent } from 'effector'

          export const myDomain = createDomain()

          export const addOrUpdateUserFx = myDomain.createEffect()
          export const {
            $currentPermissions,
            resetSelectedPermissions
          } = permissionSelectionFactory({ domain: myDomain })
          export const submittedForm = myDomain.createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
        options: [DEFAULT_CONFIG],
      });
    });

    it("preserves destructured factory results mixed with multiple unit types", async () => {
      await invalid({
        output: dedent`
          import { createDomain, createEffect, createEvent } from 'effector'

          export const myDomain = createDomain()

          export const submittedForm = myDomain.createEvent()

          export const addOrUpdateUserFx = myDomain.createEffect()

          export const {
            $currentPermissions,
            resetSelectedPermissions
          } = permissionSelectionFactory({ domain: myDomain })
        `,
        code: dedent`
          import { createDomain, createEffect, createEvent } from 'effector'

          export const myDomain = createDomain()

          export const addOrUpdateUserFx = myDomain.createEffect()
          export const {
            $currentPermissions,
            resetSelectedPermissions
          } = permissionSelectionFactory({ domain: myDomain })
          export const submittedForm = myDomain.createEvent()
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
        options: [DEFAULT_CONFIG],
      });
    });

    it("handles real-world code with destructured factory and multiple unit types", async () => {
      await invalid({
        code: dedent`
          import { toast } from '@ff/ui-kit';
          import { combine, createDomain, createEffect } from 'effector';
          import { createGate } from 'effector-react';

          import type { CreateUserForGroupPayload } from '@shared/types/permissionGroups/createUser';

          import { router } from '@app/router';
          import { $groupPermissionOptions } from '@models/common/groupPermissions';
          import { $userInfo } from '@models/common/userSearch';
          import { $groupPermissionInfo } from '@models/permissionGroups/group/info';
          import { userService } from '@services/user/user';
          import { permissionSelectionFactory } from '@shared/utils/factories/permissionSelectionFactory';

          export const CreateUserGate = createGate();

          export const createUserDomain = createDomain();

          export const addOrUpdateUserFx = createUserDomain.createEffect(userService.addOrUpdateUser);

          export const $initialPermissions = combine(
            $userInfo,
            $groupPermissionInfo,
            (userInfo, groupPermissionInfo) => {
              const currentGroupId = groupPermissionInfo ? [String(groupPermissionInfo.info.id)] : [];
              const userGroupIds = userInfo?.groupPermissions?.map((gp) => String(gp.id)) ?? [];

              return [...new Set([...currentGroupId, ...userGroupIds])];
            }
          );

          export const {
            $currentPermissions,
            $selectedPermissions,
            resetSelectedPermissions,
            setSelectedPermissions
          } = permissionSelectionFactory({
            domain: createUserDomain,
            $initialPermissions
          });
          export const submittedFormForGroup = createUserDomain.createEvent<CreateUserForGroupPayload>();

          export const navigateBackFx = createUserDomain.createEffect(() => {
            return router.navigate(-1);
          });

          export const showUserCreateSuccessToastFx = createEffect(() => {
            toast('Пользователь успешно создан', {
              type: 'success',
              position: 'top-right'
            });
          });

          export const showUserCreateFailedToastFx = createEffect(() => {
            toast('Не удалось создать пользователя', {
              type: 'danger',
              position: 'top-right'
            });
          });

          export const $createUserForGroup = combine({
            formPending: addOrUpdateUserFx.pending,
            groupPermissionOptions: $groupPermissionOptions
          });
        `,
        output: dedent`
          import { toast } from '@ff/ui-kit';
          import { combine, createDomain, createEffect } from 'effector';
          import { createGate } from 'effector-react';

          import type { CreateUserForGroupPayload } from '@shared/types/permissionGroups/createUser';

          import { router } from '@app/router';
          import { $groupPermissionOptions } from '@models/common/groupPermissions';
          import { $userInfo } from '@models/common/userSearch';
          import { $groupPermissionInfo } from '@models/permissionGroups/group/info';
          import { userService } from '@services/user/user';
          import { permissionSelectionFactory } from '@shared/utils/factories/permissionSelectionFactory';

          export const CreateUserGate = createGate();

          export const createUserDomain = createDomain();

          export const submittedFormForGroup = createUserDomain.createEvent<CreateUserForGroupPayload>();

          export const addOrUpdateUserFx = createUserDomain.createEffect(userService.addOrUpdateUser);
          export const navigateBackFx = createUserDomain.createEffect(() => {
            return router.navigate(-1);
          });
          export const showUserCreateSuccessToastFx = createEffect(() => {
            toast('Пользователь успешно создан', {
              type: 'success',
              position: 'top-right'
            });
          });
          export const showUserCreateFailedToastFx = createEffect(() => {
            toast('Не удалось создать пользователя', {
              type: 'danger',
              position: 'top-right'
            });
          });

          export const $initialPermissions = combine(
            $userInfo,
            $groupPermissionInfo,
            (userInfo, groupPermissionInfo) => {
              const currentGroupId = groupPermissionInfo ? [String(groupPermissionInfo.info.id)] : [];
              const userGroupIds = userInfo?.groupPermissions?.map((gp) => String(gp.id)) ?? [];

              return [...new Set([...currentGroupId, ...userGroupIds])];
            }
          );
          export const $createUserForGroup = combine({
            formPending: addOrUpdateUserFx.pending,
            groupPermissionOptions: $groupPermissionOptions
          });

          export const {
            $currentPermissions,
            $selectedPermissions,
            resetSelectedPermissions,
            setSelectedPermissions
          } = permissionSelectionFactory({
            domain: createUserDomain,
            $initialPermissions
          });
        `,
        errors: [
          {
            messageId: "incorrectOrder",
          },
        ],
        options: [DEFAULT_CONFIG],
      });
    });
  });

  describe("destructured declarations with dependencies", () => {
    it("places destructured factory before units that depend on its exports", async () => {
      await invalid({
        output: dedent`
          import { combine, createDomain, createEffect } from 'effector';

          export const userDetailDomain = createDomain();

          export const submittedForm = userDetailDomain.createEvent();

          export const getUserInfoFx = userDetailDomain.createEffect(userService.getUserInfo);
          export const addOrUpdateUserFx = userDetailDomain.createEffect(userService.addOrUpdateUser);

          export const $userInfo = userDetailDomain.createStore(null);
          export const $submittedForm = userDetailDomain.createStore(null);

          export const $initialPermissions = $userInfo.map(
            (userInfo) => userInfo?.groupPermissions?.map((group) => String(group.id)) ?? []
          );
          export const {
            $currentPermissions,
            $selectedPermissions,
            resetSelectedPermissions,
            setSelectedPermissions
          } = permissionSelectionFactory({
            domain: userDetailDomain,
            $initialPermissions
          });
          export const $userDetail = combine({
            currentPermissions: $currentPermissions,
            loading: getUserInfoFx.pending,
            userInfo: $userInfo
          });
        `,
        code: dedent`
          import { combine, createDomain, createEffect } from 'effector';

          export const userDetailDomain = createDomain();

          export const getUserInfoFx = userDetailDomain.createEffect(userService.getUserInfo);
          export const $userInfo = userDetailDomain.createStore(null);

          export const $initialPermissions = $userInfo.map(
            (userInfo) => userInfo?.groupPermissions?.map((group) => String(group.id)) ?? []
          );

          export const {
            $currentPermissions,
            $selectedPermissions,
            resetSelectedPermissions,
            setSelectedPermissions
          } = permissionSelectionFactory({
            domain: userDetailDomain,
            $initialPermissions
          });

          export const submittedForm = userDetailDomain.createEvent();
          export const addOrUpdateUserFx = userDetailDomain.createEffect(userService.addOrUpdateUser);
          export const $submittedForm = userDetailDomain.createStore(null);

          export const $userDetail = combine({
            currentPermissions: $currentPermissions,
            loading: getUserInfoFx.pending,
            userInfo: $userInfo
          });
        `,
        errors: [{ messageId: "incorrectOrder" }],
        options: [DEFAULT_CONFIG],
      });
    });

    it("places multiple destructured factories before units that depend on them", async () => {
      // MyEvent (event) comes after $combined (computed) — that's the violation.
      // The two destructured factories are unknown statements and should be preserved at the end.
      await invalid({
        output: dedent`
          import { combine, createDomain } from 'effector';

          export const myDomain = createDomain();

          export const myEvent = myDomain.createEvent();

          export const myFx = myDomain.createEffect();

          export const $myStore = myDomain.createStore(null);

          export const $combined = combine({
            store: $myStore
          });

          export const {
            $itemA,
            setItemA
          } = factoryA({ domain: myDomain });
          export const {
            $itemB,
            setItemB
          } = factoryB({ domain: myDomain });
        `,
        code: dedent`
          import { combine, createDomain } from 'effector';

          export const myDomain = createDomain();

          export const myFx = myDomain.createEffect();

          export const {
            $itemA,
            setItemA
          } = factoryA({ domain: myDomain });

          export const {
            $itemB,
            setItemB
          } = factoryB({ domain: myDomain });

          export const myEvent = myDomain.createEvent();

          export const $myStore = myDomain.createStore(null);

          export const $combined = combine({
            store: $myStore
          });
        `,
        errors: [{ messageId: "incorrectOrder" }],
        options: [DEFAULT_CONFIG],
      });
    });

    it("does not report error when destructured factory is already after dependent units", async () => {
      await valid({
        code: dedent`
          import { combine, createDomain } from 'effector';

          export const myDomain = createDomain();

          export const myEvent = myDomain.createEvent();

          export const myFx = myDomain.createEffect();

          export const $myStore = myDomain.createStore(null);

          export const $combined = combine({ store: $myStore });

          export const {
            $currentPermissions,
            resetPermissions
          } = permissionSelectionFactory({ domain: myDomain });
        `,
        options: [DEFAULT_CONFIG],
      });
    });

    it("handles real-world user detail example with destructured factory and dependencies", async () => {
      await invalid({
        code: dedent`
          import { toast } from '@ff/ui-kit';
          import { combine, createDomain, createEffect } from 'effector';
          import { createGate } from 'effector-react';

          import type { UserAddOrUpdateRequest, UserInfoResponse } from '@services/user/types';

          import { router } from '@app/router';
          import { $groupPermissionOptions } from '@models/common/groupPermissions';
          import { userService } from '@services/user/user';
          import { permissionSelectionFactory } from '@shared/utils/factories/permissionSelectionFactory';

          export const UserDetailGate = createGate<string>();

          export const userDetailDomain = createDomain();

          export const getUserInfoFx = userDetailDomain.createEffect(userService.getUserInfo);
          export const $userInfo = userDetailDomain.createStore<UserInfoResponse | null>(null);

          export const $initialPermissions = $userInfo.map(
            (userInfo) => userInfo?.groupPermissions?.map((group) => String(group.id)) ?? []
          );

          export const {
            $currentPermissions,
            $selectedPermissions,
            resetSelectedPermissions,
            setSelectedPermissions
          } = permissionSelectionFactory({
            domain: userDetailDomain,
            $initialPermissions
          });

          export const submittedForm = userDetailDomain.createEvent<UserAddOrUpdateRequest>();
          export const addOrUpdateUserFx = userDetailDomain.createEffect(userService.addOrUpdateUser);
          export const $submittedForm = userDetailDomain.createStore<UserAddOrUpdateRequest | null>(null);

          export const deleteUser = userDetailDomain.createEvent<string>();
          export const deleteUserFx = userDetailDomain.createEffect(userService.deleteUser);

          export const navigateBackFx = userDetailDomain.createEffect(() => {
            return router.navigate(-1);
          });

          export const showUserUpdateSuccessToastFx = createEffect(() => {
            toast('Пользователь успешно обновлен', {
              type: 'success',
              position: 'top-right'
            });
          });

          export const showUserUpdateFailedToastFx = createEffect(() => {
            toast('Не удалось обновить пользователя', {
              type: 'danger',
              position: 'top-right'
            });
          });

          export const showUserDeleteSuccessToastFx = createEffect(() => {
            toast('Пользователь успешно удален', {
              type: 'success',
              position: 'top-right'
            });
          });

          export const showUserDeleteFailedToastFx = createEffect(() => {
            toast('Не удалось удалить пользователя', {
              type: 'danger',
              position: 'top-right'
            });
          });

          export const $userDetail = combine({
            currentPermissions: $currentPermissions,
            deletePending: deleteUserFx.pending,
            formPending: addOrUpdateUserFx.pending,
            loading: getUserInfoFx.pending,
            permissionOptions: $groupPermissionOptions,
            userInfo: $userInfo
          });
        `,
        output: dedent`
          import { toast } from '@ff/ui-kit';
          import { combine, createDomain, createEffect } from 'effector';
          import { createGate } from 'effector-react';

          import type { UserAddOrUpdateRequest, UserInfoResponse } from '@services/user/types';

          import { router } from '@app/router';
          import { $groupPermissionOptions } from '@models/common/groupPermissions';
          import { userService } from '@services/user/user';
          import { permissionSelectionFactory } from '@shared/utils/factories/permissionSelectionFactory';

          export const UserDetailGate = createGate<string>();

          export const userDetailDomain = createDomain();

          export const submittedForm = userDetailDomain.createEvent<UserAddOrUpdateRequest>();
          export const deleteUser = userDetailDomain.createEvent<string>();

          export const getUserInfoFx = userDetailDomain.createEffect(userService.getUserInfo);
          export const addOrUpdateUserFx = userDetailDomain.createEffect(userService.addOrUpdateUser);
          export const deleteUserFx = userDetailDomain.createEffect(userService.deleteUser);
          export const navigateBackFx = userDetailDomain.createEffect(() => {
            return router.navigate(-1);
          });
          export const showUserUpdateSuccessToastFx = createEffect(() => {
            toast('Пользователь успешно обновлен', {
              type: 'success',
              position: 'top-right'
            });
          });
          export const showUserUpdateFailedToastFx = createEffect(() => {
            toast('Не удалось обновить пользователя', {
              type: 'danger',
              position: 'top-right'
            });
          });
          export const showUserDeleteSuccessToastFx = createEffect(() => {
            toast('Пользователь успешно удален', {
              type: 'success',
              position: 'top-right'
            });
          });
          export const showUserDeleteFailedToastFx = createEffect(() => {
            toast('Не удалось удалить пользователя', {
              type: 'danger',
              position: 'top-right'
            });
          });

          export const $userInfo = userDetailDomain.createStore<UserInfoResponse | null>(null);
          export const $submittedForm = userDetailDomain.createStore<UserAddOrUpdateRequest | null>(null);

          export const $initialPermissions = $userInfo.map(
            (userInfo) => userInfo?.groupPermissions?.map((group) => String(group.id)) ?? []
          );
          export const {
            $currentPermissions,
            $selectedPermissions,
            resetSelectedPermissions,
            setSelectedPermissions
          } = permissionSelectionFactory({
            domain: userDetailDomain,
            $initialPermissions
          });
          export const $userDetail = combine({
            currentPermissions: $currentPermissions,
            deletePending: deleteUserFx.pending,
            formPending: addOrUpdateUserFx.pending,
            loading: getUserInfoFx.pending,
            permissionOptions: $groupPermissionOptions,
            userInfo: $userInfo
          });
        `,
        errors: [{ messageId: "incorrectOrder" }],
        options: [DEFAULT_CONFIG],
      });
    });
  });
});
