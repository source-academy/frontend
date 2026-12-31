# CSS modules

A component's styles live in a module, `src/styles/ComponentName.module.scss`:

```tsx
import classes from 'src/styles/McqChooser.module.scss';

<Card className={classNames(classes['mcq-content-parent'], 'col-xs-12')}>
```

The build renames each class in a module, so it cannot collide with a class elsewhere. Nothing checks the string in `classes['...']`: a misspelt name gives no class and no error.

Global styles (`src/styles/index.scss` and the files it imports) are for variables, third-party imports, rules for the whole site, and rules that several components share.

## Names that stay global

Write `:global(.name)` in a module for a class that the module must not rename:

- a library creates or expects it, such as Blueprint's `.#{$ns}-card` or Ace's `.ace_gutter`;
- another stylesheet selects it. Keep the global name on the element and add the module's class beside it, as `ControlBar` does.

## Sharing instead of copying

Put rules that two modules need in a partial, as a mixin (`_outputMixins.scss`, `_stepperMixins.scss`), or put variables there (`_codeColors.scss`). A partial that modules import must emit no CSS of its own, or every importing module emits it again. So do not import `_global.scss` in a module: for its colours use the custom properties, such as `var(--cadet-color-2)`, and for an image write the path, such as `url('../assets/name.jpg')`. For Blueprint's `$ns`, import `@blueprintjs/core/lib/scss/variables`.

## Traps

**Cascade layers.** Blueprint and Tailwind's utilities are in cascade layers (`src/styles/global.css`), and modules are not. A normal declaration in a module therefore beats one of theirs, however specific their selector is: a Tailwind class on an element cannot override what a module sets there. Change the module's rule.

**Load order.** When two rules that match an element are equally specific, the one loaded later wins. Of the styles outside layers, the global ones load before modules, and the order between modules is not something to rely on. So moving a rule into a module can change which rule wins, even though its selector is unchanged. Make the rule that has to win more specific, or the other one less.

**Selector lists inside `:global` blocks.** In a `:global { }` block nested under a local class, only the first selector of a list gets the local class renamed. Write `:is(.a, .b)` instead of `.a, .b`; it has the specificity of the most specific selector in it.

## Checking a change

Tests do not catch a style that has stopped applying. Look at the pages that use the component, including a phone width, and compare computed styles with the default branch. A view that was not looked at is where a regression hides.
