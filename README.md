# Source Academy Frontend

[![Build Status](https://github.com/source-academy/frontend/actions/workflows/build-development.yml/badge.svg)](https://github.com/source-academy/frontend/actions)
[![Coverage Status](https://coveralls.io/repos/github/source-academy/frontend/badge.svg?branch=main)](https://coveralls.io/github/source-academy/frontend?branch=main)
[![License](https://img.shields.io/github/license/source-academy/frontend)](https://github.com/source-academy/frontend/blob/main/LICENSE)

The Source Academy (<https://sourceacademy.org/>) is an online experiential environment for computational thinking, originally developed for courses that use the book [_Structure and Interpretation of Computer Programs, JavaScript Edition_](https://sourceacademy.org/sicpjs) (SICP JS), supporting a wide range of programming languages and pedagogical approaches. It is developed by a community of learners, also called "Source Academy". This repository houses the sources for the frontend of the Source Academy, written in ReactJS with Redux.

## Features

- Playground to write and test programs
- Built-in stepper, data visualizer, and environment visualizer to debug your programs
- Assessments (Missions/Quests/Contests) to solve challenging problems while learning about programming fundamentals
- Sessions for collaborative programming
- Integration with Google Drive and Github
- Graphic-novel-style game to provide context for themed assessments
- Grading System to grade and comment on submitted assessments

## Build and test

1. Install the version of Node.js in `.node-version` (Node 24; see the [Node.js version](https://docs.sourceacademy.org/developer/node-version) page).
2. Run `corepack enable`, which provides the version of `yarn` in `package.json`.
3. Run `yarn install`.
4. Run `yarn start`, and open <http://localhost:8000>. The first start can take a couple of minutes.

Run the tests with `yarn test`, and check formatting and lint with `yarn format:ci` and `yarn lint`.

Without a `.env` file you get the Playground and its tools, without login or assessments. For those, copy `.env.example` to `.env` and run a local [backend](https://github.com/source-academy/backend#developer-setup): the example values match its default development configuration.

## Documentation

- [Working on the frontend](docs/development.md): installation problems, environment variables, the source layout, dead-code checks and notes on larger features.
- [Source Academy documentation](https://docs.sourceacademy.org).

## License

All sources in this repository are licensed under the [Apache License Version 2](https://www.apache.org/licenses/LICENSE-2.0.txt).
