``` ucm
scratch/main> find.all Map.get

  1.  lib.unison_base_7_30_0.data.Map.get : k
                                            -> Map k v
                                            -> Optional v
  2.  lib.unison_base_7_30_0.data.NatMap.get : Nat
                                               -> NatMap a
                                               -> Optional a
  3.  lib.unison_base_7_30_0.data.Map.get.doc : Doc
  4.  lib.unison_base_7_30_0.data.Map.get.tests.spec : [Result]
  5.  lib.unison_base_7_30_0.data.Map.getMax : Map k v
                                               -> Optional
                                                 (k, v)
  6.  lib.unison_base_7_30_0.data.Map.getMax.doc : Doc
  7.  lib.unison_base_7_30_0.data.Map.getMax.tests.isMax : [Result]
  8.  lib.unison_base_7_30_0.data.Map.getMin : Map k v
                                               -> Optional
                                                 (k, v)
  9.  lib.unison_base_7_30_0.data.Map.getMin.doc : Doc
  10. lib.unison_base_7_30_0.data.Map.getMin.tests.isMin : [Result]
  11. lib.unison_base_7_30_0.data.Map.getOrAbort : k
                                                   -> Map k v
                                                   ->{Abort} v
  12. lib.unison_base_7_30_0.data.Map.getOrAbort.doc : Doc
  13. lib.unison_base_7_30_0.data.Map.getOrBug : k
                                                 -> msg
                                                 -> Map k v
                                                 -> v
  14. lib.unison_base_7_30_0.data.Map.getOrBug.doc : Doc
  15. lib.unison_base_7_30_0.data.Map.getOrElse : v
                                                  -> k
                                                  -> Map k v
                                                  -> v
  16. lib.unison_base_7_30_0.data.Map.getOrElse.doc : Doc
  17. lib.unison_base_7_30_0.data.Map.getOrElse.tests.spec : [Result]
  18. lib.unison_base_7_30_0.data.Map.getOrThrow : e
                                                   -> k
                                                   -> Map k v
                                                   ->{Throw e} v
  19. lib.unison_base_7_30_0.data.Map.getOrThrow.doc : Doc
  20. lib.unison_base_7_30_0.data.NatMap.get.doc : Doc
  21. lib.unison_base_7_30_0.data.NatMap.getAbove : Nat
                                                    -> NatMap v
                                                    -> Optional
                                                      (Nat, v)
  22. lib.unison_base_7_30_0.data.NatMap.getAbove.doc : Doc
  23. lib.unison_base_7_30_0.data.NatMap.getAtLeast : Nat
                                                      -> NatMap
                                                        v
                                                      -> Optional
                                                        (Nat, v)
  24. lib.unison_base_7_30_0.data.NatMap.getAtLeast.doc : Doc
  25. lib.unison_base_7_30_0.data.NatMap.getAtMost : Nat
                                                     -> NatMap v
                                                     -> Optional
                                                       (Nat, v)
  26. lib.unison_base_7_30_0.data.NatMap.getAtMost.doc : Doc
  27. lib.unison_base_7_30_0.data.NatMap.getBelow : Nat
                                                    -> NatMap v
                                                    -> Optional
                                                      (Nat, v)
  28. lib.unison_base_7_30_0.data.NatMap.getBelow.doc : Doc
  29. lib.unison_base_7_30_0.data.NatMap.getMax : NatMap a
                                                  ->{Abort} a
  30. lib.unison_base_7_30_0.data.NatMap.getMax.doc : Doc
  31. lib.unison_base_7_30_0.data.NatMap.getMin : NatMap a
                                                  ->{Abort} a
  32. lib.unison_base_7_30_0.data.NatMap.getMin.doc : Doc
  33. lib.unison_base_7_30_0.data.NatMap.getOrAbort : Nat
                                                      -> NatMap
                                                        a
                                                      ->{Abort} a
  34. lib.unison_base_7_30_0.data.NatMap.getOrAbort.doc : Doc
  35. lib.unison_base_7_30_0.data.NatMap.getOrBug : Nat
                                                    -> msg
                                                    -> NatMap v
                                                    -> v
  36. lib.unison_base_7_30_0.data.NatMap.getOrBug.doc : Doc
  37. lib.unison_base_7_30_0.data.NatMap.getOrElse : Nat
                                                     -> a
                                                     -> NatMap a
                                                     -> a
  38. lib.unison_base_7_30_0.data.NatMap.getOrElse.doc : Doc
```
