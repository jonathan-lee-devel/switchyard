# @jdevel/switchyard-common

## 0.2.0

### Minor Changes

- f3f76e3: Add the user attributes a project defines for its flags: `UserAttributeDto`, `CreateUserAttributeDto` and `UpdateUserAttributeDto`, the `DEFAULT_USER_ATTRIBUTES` a new project starts with, `USER_ATTRIBUTE_NAME_PATTERN` and `USER_ATTRIBUTE_NAME_MAX_LENGTH`, and `strategyAttributes()`, which lists the attributes a flag's strategy reads.

## 0.1.0

### Minor Changes

- 7665be2: First release. `@jdevel/switchyard-angular-client-sdk` serves feature flags as Angular signals that update live over server-sent events, with typed flags, server-side rendering and a testing helper. `@jdevel/switchyard-common` holds the API's types and the flag evaluation every Switchyard SDK follows.
