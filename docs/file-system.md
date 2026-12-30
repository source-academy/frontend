# The file system

The Source Academy makes use of [BrowserFS](https://github.com/jvilk/BrowserFS), an in-browser file system that emulates the [Node.js file system API](http://nodejs.org/api/fs.html) and supports storing and retrieving files from various backends.

## Accessing the File System

After the Redux store is initialised, so is the file system.
At the root of the app `src/index.tsx`, we call `createInBrowserFileSystem` (`src/bootstrap/fileSystem.ts`) with the store passed in as parameter. The files are kept in IndexedDB.
The file system can then be accessed in other parts of the application via:

```typescript
const fileSystem = useTypedSelector(state => state.fileSystem.inBrowserFileSystem);
```

## Handling File System Updates

While BrowserFS [emulates the Node.js file system API](https://jvilk.com/browserfs/1.4.1/#browserfs-api-documentation), it does not support the various file system listeners present in Node.js such as [`watch`](https://nodejs.org/api/fs.html#fswatchfilename-options-listener). More specifically, the interface exists but the operation is not supported in any of the backends:

![BrowserFS `watch` is unsupported](https://user-images.githubusercontent.com/5585517/193619443-8b52e592-ef05-4bb4-8e47-68779cf1181e.png)

There is an [open issue in the BrowserFS repository requesting for file system listener support](https://github.com/jvilk/BrowserFS/issues/163) from November 2016, but it shows no signs of progress and is unlikely to ever be implemented.

The inability to watch for file system changes brings about complications when it comes to the handling of file system updates. For example, when a file is added to a directory in one of the React components, how do we tell another component that lists the files in the same directory to refresh its list of files from the file system? Let us call the component responsible for updating the file system _Component U_ and the component responsible for reading from the file system _Component R_. Assuming we want to avoid implementing our own file system listeners (due to the complexity of doing so), we then have the following 4 cases:

1. _Component U_ and _Component R_ are the same component.

   This is fairly trivial; we can trigger a read after the update is performed easily.

1. _Component R_ is an ancestor of _Component U_.

   In this case, we can pass the read function as a prop down the component tree. In _Component U_, we call the read function after the update is performed.

1. _Component U_ is an ancestor of _Component R_.

   After the update, we will need to force _Component R_ to re-render so as to read the updated file system state. Unfortunately, this is not the idiomatic approach in React; child components re-render automatically when the props passed in change. While we pass the `fileSystem` around the components as a prop, it is merely an interface which does not reflect the state of the file system it describes. As such, there is no way for the child component to know that the underlying file system has updated.

   To get around this, we can pass in a `key` prop to _Component R_. When the value of `key` changes, _Component R_ will be forced to re-render. Then in _Component U_, we keep track of some arbitrary state that we use as the value to `key`:

   ```typescript
   const [key, setKey] = React.useState<number>(0);
   const forceRefresh = () => setKey((key + 1) % 2);
   ```

   When `forceRefresh` is called, _Component R_ will be forcibly re-rendered. **This should be used sparingly.**

1. Neither _Component U_ nor _Component R_ are ancestors of the other.

   The state of _Component R_ will have to be managed in the lowest common ancestor component, which then simplifies this case to Case 2. However, this muddies the responsibilities of each component and results in tight coupling.

Currently, the above workarounds satisfy our needs without adding too much complexity (especially since we do not have any instances of Case 4). However, if our use cases evolve to be more complex, implementing file system watchers would probably be necessary.

## Lack of Options

Despite being modelled after the Node.js file system API, most of the interfaces do not take in an `options` object. This results in certain file operations being impossible without us writing additional code.

An example of this can be seen in the `rmdir` function when attempting to recursively remove a directory and its contents. In Node.js, [`rmdir` takes in `recursive` as an additional option](https://nodejs.org/api/fs.html#fspromisesrmdirpath-options) to determine whether recursive directory removal should be performed. Because BrowserFS's `rmdir` implementation does not accept an `options` object, recursive directory removal is not available to us out of the box.

Additional file system behaviour that we need is implemented in `src/commons/fileSystem/utils.ts`.

## Other Things to Note

- Not all backends support the synchronous versions of operations.
  When using a synchronous operation with a backend that does not support it, the error messages can be quite cryptic.
  The list of backends and their support of the various APIs can be found [here](https://jvilk.com/browserfs/1.4.1/#overview-of-backends).
