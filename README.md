# eslint-plugin-effector-units-order

An ESLint plugin that enforces a consistent order for Effector units (domains, events, effects, stores, and computed values) in your codebase. Keep your Effector code organized and maintainable with automatic code reordering.

![Alt text](./assets/xd.jpg)

## ✨ Features

- 🔧 **Auto-fix** — Automatically reorders your code to match the configured order
- 📦 **Grouping** — Organize units into logical groups for better code structure
- 📏 **Empty lines** — Configurable spacing between groups (0-3 lines)
- 🏭 **Custom factories** — Support for custom unit factories and factory methods
- 🌐 **Domain support** — Works with `domain.createEvent()`, `domain.createEffect()`, and other domain methods
- 🧮 **Computed stores** — Supports `combine()` and `or()` from patronum
- ⚙️ **Flexible configuration** — Configure via rule options or ESLint shared settings
- 📋 **ESLint 9+** — Supports both flat config and legacy `.eslintrc` format

## 📦 Installation

```bash
# npm
npm install -D eslint-plugin-effector-units-order

# pnpm
pnpm add -D eslint-plugin-effector-units-order

# yarn
yarn add -D eslint-plugin-effector-units-order
```

## 🚀 Quick Start

### ESLint Flat Config (ESLint 9+)

```javascript
// eslint.config.js
import effectorOrder from "eslint-plugin-effector-units-order";

export default [
  // Use recommended config
  effectorOrder.configs.recommended,
];
```

### Legacy Config (.eslintrc)

```json
{
  "extends": ["plugin:effector-order/recommended-legacy"]
}
```

## 📖 Usage

### Recommended Configuration

The recommended configuration enforces the following order:

1. **`domain`** — `createDomain()`
2. **`events`** — `createEvent()`, `domain.createEvent()`
3. **`effects`** — `createEffect()`, `domain.createEffect()`
4. **`stores`** — `createStore()`, `domain.createStore()`
5. **`computed`** — `combine()`, `or()`

With 1 empty line between groups for better readability.

### Custom Configuration

```javascript
// eslint.config.js
import effectorOrder from "eslint-plugin-effector-units-order";

export default [
  {
    plugins: {
      "effector-order": effectorOrder,
    },
    rules: {
      "effector-order/keep-units-order": [
        "error",
        {
          order: ["domain", "events", "effects", "stores", "computed"],
          emptyLinesBetweenGroups: 1,
        },
      ],
    },
  },
];
```

## ⚙️ Options

| Option                    | Type       | Default                                                 | Description                                      |
| ------------------------- | ---------- | ------------------------------------------------------- | ------------------------------------------------ |
| `order`                   | `string[]` | `['domain', 'events', 'effects', 'stores', 'computed']` | Defines the order of unit groups                 |
| `emptyLinesBetweenGroups` | `number`   | `1`                                                     | Number of empty lines between groups (0-3)       |
| `groups`                  | `object`   | See below                                               | Custom group definitions and factory mappings    |
| `customFactories`         | `object`   | `{}`                                                    | Maps custom factory functions to specific groups |
| `packages`                | `string[]` | `['effector', 'patronum']`                              | Packages to detect imports from                  |

### Default Groups

```javascript
{
  domain: { factories: ['createDomain'] },
  events: { factories: ['createEvent'] },
  effects: { factories: ['createEffect'] },
  stores: { factories: ['createStore'] },
  computed: { factories: ['combine', 'or'] },
}
```

## 📋 Examples

### Basic Usage

#### ❌ Incorrect Order

```typescript
import { createStore, createEvent, createDomain } from "effector";

export const $user = createStore(null); // ❌ Store before event
export const userClicked = createEvent(); // ❌ Event before domain
export const userDomain = createDomain();
```

#### ✅ Correct Order

```typescript
import { createStore, createEvent, createDomain } from "effector";

export const userDomain = createDomain();

export const userClicked = createEvent();

export const $user = createStore(null);
```

### Domain Methods

The plugin also recognizes units created via domain methods:

```typescript
import { createDomain } from "effector";

export const userDomain = createDomain();

export const userClicked = userDomain.createEvent();
export const fetchUserFx = userDomain.createEffect();

export const $user = userDomain.createStore(null);
```

### Computed Stores

Computed stores using `combine()` and `or()` from patronum are properly recognized:

```typescript
import { createStore, combine } from "effector";
import { or } from "patronum";

export const $isLoading = createStore(false);
export const $error = createStore(null);

export const $hasIssues = or($isLoading, $error);
export const $state = combine({
  isLoading: $isLoading,
  error: $error,
});
```

### Custom Factories

You can map custom factory functions to specific groups:

```javascript
// eslint.config.js
export default [
  {
    plugins: { "effector-order": effectorOrder },
    rules: {
      "effector-order/keep-units-order": [
        "error",
        {
          order: ["domain", "events", "effects", "stores", "computed"],
          customFactories: {
            tableStateFactory: "stores",
            permissionSelectionFactory: "stores",
          },
        },
      ],
    },
  },
];
```

### Custom Groups

Define your own groups with custom factory mappings:

```javascript
// eslint.config.js
export default [
  {
    plugins: { "effector-order": effectorOrder },
    rules: {
      "effector-order/keep-units-order": [
        "error",
        {
          order: ["domain", "actions", "data", "computed"],
          groups: {
            actions: { factories: ["createEvent", "createEffect"] },
            data: { factories: ["createStore"] },
          },
        },
      ],
    },
  },
];
```

### No Empty Lines Between Groups

You can disable empty lines between groups by setting `emptyLinesBetweenGroups` to `0`:

```javascript
// eslint.config.js
export default [
  {
    plugins: { "effector-order": effectorOrder },
    rules: {
      "effector-order/keep-units-order": [
        "error",
        {
          order: ["domain", "events", "effects", "stores"],
          emptyLinesBetweenGroups: 0,
        },
      ],
    },
  },
];
```

**Result:**

```typescript
export const userDomain = createDomain();
export const userClicked = createEvent();
export const fetchUserFx = createEffect();
export const $user = createStore(null);
```

## 🔧 Shared Settings

You can also configure the plugin via ESLint shared settings. This is useful when you want to share the same configuration across multiple rules or files:

```javascript
// eslint.config.js
export default [
  {
    plugins: { "effector-order": effectorOrder },
    settings: {
      "effector-units-order": {
        order: ["domain", "events", "effects", "stores", "computed"],
        emptyLinesBetweenGroups: 1,
      },
    },
    rules: {
      "effector-order/keep-units-order": "error",
    },
  },
];
```

> **Note:** Rule options take precedence over shared settings. If you specify options directly in the rule configuration, they will override the shared settings.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request. For major changes, please open an issue first to discuss what you would like to change.

## 📄 License

MIT © [Nikita](https://github.com/zeroqs)
