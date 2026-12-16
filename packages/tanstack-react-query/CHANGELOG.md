# @powersync/tanstack-react-query

## 0.3.10

### Patch Changes

- Updated dependencies [2f9b426]
  - @powersync/react@2.3.1

## 0.3.9

### Patch Changes

- Updated dependencies [0c8dd09]
- Updated dependencies [4872d07]
- Updated dependencies [9e38386]
  - @powersync/react@2.3.0
  - @powersync/common@2.5.1
  - @powersync/shared-internals@1.6.1

## 0.3.8

### Patch Changes

- Updated dependencies [a73f3a6]
- Updated dependencies [7098ed1]
  - @powersync/shared-internals@1.6.0
  - @powersync/react@2.2.1

## 0.3.7

### Patch Changes

- Updated dependencies [325cb95]
- Updated dependencies [109de2c]
- Updated dependencies [7600425]
- Updated dependencies [d1cec54]
- Updated dependencies [9be90b3]
- Updated dependencies [8327200]
- Updated dependencies [11a6bf3]
- Updated dependencies [7d5255f]
- Updated dependencies [d6a9cb4]
- Updated dependencies [59f1618]
- Updated dependencies [9fe7e5f]
  - @powersync/shared-internals@1.5.0
  - @powersync/common@2.5.0
  - @powersync/react@2.2.0

## 0.3.6

### Patch Changes

- Updated dependencies [582babe]
- Updated dependencies [774ecf9]
- Updated dependencies [20ea996]
- Updated dependencies [fe8ad22]
- Updated dependencies [fe8ad22]
- Updated dependencies [5a8ed5e]
- Updated dependencies [582babe]
- Updated dependencies [2a62930]
- Updated dependencies [1a209a0]
  - @powersync/react@2.1.0
  - @powersync/shared-internals@1.4.0
  - @powersync/common@2.4.0

## 0.3.5

### Patch Changes

- Updated dependencies [7bae50c]
- Updated dependencies [3d0d5c4]
- Updated dependencies [7bae50c]
  - @powersync/react@2.0.2
  - @powersync/common@2.3.1
  - @powersync/shared-internals@1.3.1

## 0.3.4

### Patch Changes

- Updated dependencies [9c8f1e3]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
- Updated dependencies [7c80576]
  - @powersync/shared-internals@1.3.0
  - @powersync/common@2.3.0
  - @powersync/react@2.0.1

## 0.3.3

### Patch Changes

- Updated dependencies [7223ab2]
  - @powersync/common@2.2.1
  - @powersync/react@2.0.1
  - @powersync/shared-internals@1.2.0

## 0.3.2

### Patch Changes

- Updated dependencies [aa1f171]
- Updated dependencies [a07998d]
- Updated dependencies [3d0e2a3]
  - @powersync/shared-internals@1.2.0
  - @powersync/common@2.2.0
  - @powersync/react@2.0.1

## 0.3.1

### Patch Changes

- Updated dependencies [5af3523]
  - @powersync/common@2.1.0
  - @powersync/react@2.0.0
  - @powersync/shared-internals@1.1.1

## 0.3.0

### Patch Changes

- Updated dependencies [ce608a0]
- Updated dependencies [57373f9]
- Updated dependencies [299adaf]
- Updated dependencies [299adaf]
- Updated dependencies [5650e7f]
- Updated dependencies [2c3370d]
- Updated dependencies [06db9d8]
- Updated dependencies [6aef3ac]
  - @powersync/common@2.0.0
  - @powersync/react@2.0.0
  - @powersync/shared-internals@1.0.1

## 0.2.13

### Patch Changes

- 9825874: Respect the user-provided `enabled` option in `useQuery` and `useQueries` instead of overriding it. Queries backed by sync streams now pause via TanStack's `skipToken` until their streams have synced, leaving `enabled` fully under the caller's control (`useSuspenseQuery` always runs, since suspense rejects `skipToken`). Also fixes a stale `streamsHaveSynced` value and a race where rows written while a query's source tables were still being resolved could be missed.

## 0.2.12

### Patch Changes

- Updated dependencies [115d736]
- Updated dependencies [bd0bc41]
  - @powersync/common@1.57.0
  - @powersync/react@1.10.0

## 0.2.11

### Patch Changes

- Updated dependencies [1c6e980]
- Updated dependencies [17e23df]
  - @powersync/common@1.56.0
  - @powersync/react@1.10.0

## 0.2.10

### Patch Changes

- Updated dependencies [123fb41]
- Updated dependencies [d8d2fd0]
  - @powersync/common@1.55.0
  - @powersync/react@1.10.0

## 0.2.9

### Patch Changes

- Updated dependencies [0ee8051]
- Updated dependencies [17869e7]
- Updated dependencies [93199a7]
  - @powersync/common@1.54.0
  - @powersync/react@1.10.0

## 0.2.8

### Patch Changes

- Updated dependencies [ac183c2]
  - @powersync/common@1.53.2
  - @powersync/react@1.10.0

## 0.2.7

### Patch Changes

- Updated dependencies [8704578]
  - @powersync/common@1.53.1
  - @powersync/react@1.10.0

## 0.2.6

### Patch Changes

- Updated dependencies [a0f527c]
- Updated dependencies [94c7c9f]
- Updated dependencies [f39badb]
- Updated dependencies [947ca21]
- Updated dependencies [838479e]
- Updated dependencies [5513fad]
- Updated dependencies [739e21a]
  - @powersync/common@1.53.0
  - @powersync/react@1.10.0

## 0.2.5

### Patch Changes

- Updated dependencies [9cfca81]
  - @powersync/common@1.52.0
  - @powersync/react@1.10.0

## 0.2.4

### Patch Changes

- Updated dependencies [ccf16f0]
- Updated dependencies [4b957f0]
  - @powersync/react@1.10.0
  - @powersync/common@1.51.0

## 0.2.3

### Patch Changes

- Updated dependencies [1bbba11]
- Updated dependencies [eac163a]
- Updated dependencies [8f8ef1c]
  - @powersync/react@1.9.1
  - @powersync/common@1.50.0

## 0.2.2

### Patch Changes

- Updated dependencies [8ff6b3e]
- Updated dependencies [42afb0e]
  - @powersync/common@1.49.0
  - @powersync/react@1.9.0

## 0.2.1

### Patch Changes

- Updated dependencies [6c855cd]
  - @powersync/common@1.48.0
  - @powersync/react@1.9.0

## 0.2.0

### Minor Changes

- a5d6964: Added sync stream support to the `useQuery()` and `useQueries()` hooks.

### Patch Changes

- Updated dependencies [a5d6964]
  - @powersync/react@1.9.0

## 0.1.15

### Patch Changes

- c506299: Enable trusted publishing for the PowerSync SDK.
- Updated dependencies [d86799a]
- Updated dependencies [c506299]
- Updated dependencies [569cb41]
- Updated dependencies [8dee8d7]
  - @powersync/common@1.47.0
  - @powersync/react@1.8.3

## 0.1.14

### Patch Changes

- Updated dependencies [aaf6037]
- Updated dependencies [acf6b70]
- Updated dependencies [e39359d]
- Updated dependencies [41953bc]
- Updated dependencies [25ece59]
  - @powersync/common@1.46.0
  - @powersync/react@1.8.2

## 0.1.13

### Patch Changes

- Updated dependencies [133f376]
  - @powersync/common@1.45.0
  - @powersync/react@1.8.2

## 0.1.12

### Patch Changes

- Updated dependencies [299c6dc]
- Updated dependencies [616c2a1]
  - @powersync/common@1.44.0
  - @powersync/react@1.8.2

## 0.1.11

### Patch Changes

- Updated dependencies [9b82867]
  - @powersync/common@1.43.1
  - @powersync/react@1.8.2

## 0.1.10

### Patch Changes

- d88fc5f: Added Tanstack useQueries support. See https://tanstack.com/query/latest/docs/framework/react/reference/useQueries for more information.
- Updated dependencies [507197f]
  - @powersync/common@1.43.0
  - @powersync/react@1.8.2

## 0.1.9

### Patch Changes

- Updated dependencies [66218b2]
- Updated dependencies [3af4a2c]
  - @powersync/common@1.42.0
  - @powersync/react@1.8.2

## 0.1.8

### Patch Changes

- 3e4a25c: Don't minify releases, enable source maps.
- Updated dependencies [3e4a25c]
  - @powersync/common@1.41.1
  - @powersync/react@1.8.2

## 0.1.7

### Patch Changes

- Updated dependencies [2f8b30c]
  - @powersync/common@1.41.0
  - @powersync/react@1.8.1

## 0.1.6

### Patch Changes

- Updated dependencies [3008dbc]
- Updated dependencies [c2bc2c1]
  - @powersync/react@1.8.1
  - @powersync/common@1.40.0

## 0.1.5

### Patch Changes

- Updated dependencies [eff8cbf]
- Updated dependencies [d8236aa]
- Updated dependencies [7a5aaf5]
  - @powersync/common@1.39.0
  - @powersync/react@1.8.0

## 0.1.4

### Patch Changes

- Updated dependencies [a0ee132]
- Updated dependencies [a0ee132]
- Updated dependencies [ba72a58]
  - @powersync/common@1.38.1
  - @powersync/react@1.7.4

## 0.1.3

### Patch Changes

- Updated dependencies [ce40042]
- Updated dependencies [9003153]
- Updated dependencies [b1aca34]
- Updated dependencies [4d532d4]
  - @powersync/common@1.38.0
  - @powersync/react@1.7.3

## 0.1.2

### Patch Changes

- Updated dependencies [c191989]
  - @powersync/react@1.7.2

## 0.1.1

### Patch Changes

- Updated dependencies [876c550]
- Updated dependencies [c910c66]
- Updated dependencies [8decd49]
- Updated dependencies [9e3e3a5]
  - @powersync/common@1.37.0
  - @powersync/react@1.7.1

## 0.1.0

### Minor Changes

- 7ad251a: Updated package exports to reflect ESM nature.

### Patch Changes

- Updated dependencies [dce523a]
- Updated dependencies [7609155]
- Updated dependencies [7ad251a]
- Updated dependencies [7f2c53d]
- Updated dependencies [7ad251a]
- Updated dependencies [7ad251a]
  - @powersync/react@1.7.0
  - @powersync/common@1.36.0

## 0.0.31

### Patch Changes

- Updated dependencies [319012e]
- Updated dependencies [c7d2b53]
- Updated dependencies [c7d2b53]
- Updated dependencies [6b38551]
- Updated dependencies [a1abb15]
- Updated dependencies [c7d2b53]
  - @powersync/common@1.35.0
  - @powersync/react@1.6.0

## 0.0.30

### Patch Changes

- Updated dependencies [ab33799]
- Updated dependencies [810c6ad]
- Updated dependencies [a1aa18c]
- Updated dependencies [9fb898d]
  - @powersync/common@1.34.0
  - @powersync/react@1.5.3

## 0.0.29

### Patch Changes

- Updated dependencies [9b2bde3]
  - @powersync/common@1.33.2
  - @powersync/react@1.5.3

## 0.0.28

### Patch Changes

- Updated dependencies [ffe3095]
- Updated dependencies [36d8f28]
- Updated dependencies [53236a8]
- Updated dependencies [b7255b7]
- Updated dependencies [70a9cf5]
- Updated dependencies [d1b7fcb]
  - @powersync/common@1.33.1
  - @powersync/react@1.5.3

## 0.0.27

### Patch Changes

- Updated dependencies [cbb20c0]
- Updated dependencies [7e8bb1a]
  - @powersync/common@1.33.0
  - @powersync/react@1.5.3

## 0.0.26

### Patch Changes

- Updated dependencies [96ddd5d]
- Updated dependencies [96ddd5d]
- Updated dependencies [efc8ba9]
  - @powersync/common@1.32.0
  - @powersync/react@1.5.3

## 0.0.25

### Patch Changes

- Updated dependencies [b046ebe]
  - @powersync/common@1.31.1
  - @powersync/react@1.5.3

## 0.0.24

### Patch Changes

- Updated dependencies [0565a0a]
  - @powersync/common@1.31.0
  - @powersync/react@1.5.3

## 0.0.23

### Patch Changes

- Updated dependencies [2949d58]
- Updated dependencies [c30cbef]
  - @powersync/common@1.30.0
  - @powersync/react@1.5.3

## 0.0.22

### Patch Changes

- Updated dependencies [ed11438]
  - @powersync/common@1.29.0
  - @powersync/react@1.5.3

## 0.0.21

### Patch Changes

- Updated dependencies [6807df6]
- Updated dependencies [6807df6]
- Updated dependencies [e71dc94]
- Updated dependencies [f40ecf9]
  - @powersync/react@1.5.3
  - @powersync/common@1.28.0

## 0.0.20

### Patch Changes

- 806d5ca: Bumping tanstack query peer dependency to `^5.70.0`.

## 0.0.19

### Patch Changes

- Updated dependencies [720ad7a]
  - @powersync/common@1.27.1
  - @powersync/react@1.5.2

## 0.0.18

### Patch Changes

- Updated dependencies [b722378]
  - @powersync/common@1.27.0
  - @powersync/react@1.5.2

## 0.0.17

### Patch Changes

- Updated dependencies [f8fd814]
  - @powersync/common@1.26.0
  - @powersync/react@1.5.2

## 0.0.16

### Patch Changes

- Updated dependencies [fcb9d58]
  - @powersync/react@1.5.2

## 0.0.15

### Patch Changes

- Updated dependencies [76dfb06]
- Updated dependencies [3c595af]
- Updated dependencies [fe98172]
- Updated dependencies [85f0228]
  - @powersync/common@1.25.0
  - @powersync/react@1.5.1

## 0.0.14

### Patch Changes

- Updated dependencies [893d42b]
- Updated dependencies [0606ac2]
  - @powersync/common@1.24.0

## 0.0.13

### Patch Changes

- Updated dependencies [0f28fb3]
  - @powersync/common@1.23.0

## 0.0.12

### Patch Changes

- Updated dependencies [2c86114]
  - @powersync/common@1.22.2

## 0.0.11

### Patch Changes

- Updated dependencies [7a47778]
- Updated dependencies [4a262cd]
  - @powersync/common@1.22.1

## 0.0.10

### Patch Changes

- Updated dependencies [77a9ed2]
  - @powersync/common@1.22.0

## 0.0.9

### Patch Changes

- 3f9df96: Fixed issue with compilable queries needing a parameter value specified and fixed issue related to compilable query errors causing infinite rendering.

## 0.0.8

### Patch Changes

- 7b49661: Queries will recalculate dependent tables if schema is updated.
- Updated dependencies [7b49661]
- Updated dependencies [7b49661]
  - @powersync/common@1.21.0
  - @powersync/react@1.5.1

## 0.0.7

### Patch Changes

- Updated dependencies [96f1a87]
  - @powersync/common@1.20.2

## 0.0.6

### Patch Changes

- Updated dependencies [79d4211]
  - @powersync/common@1.20.1

## 0.0.5

### Patch Changes

- 6408783: Fixed issue with queries not reacting to local data changes or causing an infinite loop on certain sql parameters.

## 0.0.4

### Patch Changes

- Updated dependencies [c8658ca]
- Updated dependencies [2b0466f]
  - @powersync/react@1.5.0

## 0.0.3

### Patch Changes

- 9dd9f4e: Fix for some build files being excluded.

## 0.0.2

### Patch Changes

- Updated dependencies [77e196d]
  - @powersync/common@1.20.0

## 0.0.1

### Patch Changes

- c4e183a: Initial Alpha version.
