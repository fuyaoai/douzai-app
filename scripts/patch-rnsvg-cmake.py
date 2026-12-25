#!/usr/bin/env python3
"""给 react-native-svg C++ 编译关掉 -Werror=deprecated-declarations（兼容 RN 0.89 invokeJavaMethod 弃用警告）"""
import glob, os

paths = glob.glob("node_modules/react-native-svg/android/src/main/jni/CMakeLists.txt") + \
        glob.glob("apps/mobile/node_modules/react-native-svg/android/src/main/jni/CMakeLists.txt")
flag = "-Wno-error=deprecated-declarations"
for p in set(paths):
    s = open(p).read()
    if flag not in s:
        s += f'\n# patched by douzai CI for RN 0.89 compatibility\ntarget_compile_options(react_codegen_rnsvg PRIVATE {flag} -Wno-deprecated-declarations)\n'
        open(p, "w").write(s)
        print("patched", p)
    else:
        print("already patched", p)
if not paths:
    raise SystemExit("ERROR: rnsvg CMakeLists.txt not found under node_modules")
