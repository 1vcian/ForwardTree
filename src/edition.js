// Which edition of the extension this is.
//
// The Safari app sold on the App Store is already paid for, so it does not ask
// for anything more: the build made for the store writes `false` here
// (`node scripts/build.mjs safari --store`) and the sponsor and coffee links
// are left out. Every other build keeps them, including a Safari app you
// compile yourself from this repository.

export const ASKS_FOR_SUPPORT = true;
