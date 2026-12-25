#!/usr/bin/env python3
"""把 prebuild 出来的 android/app/build.gradle 的 release 签名从 debug 改成我们的正式 keystore"""
import os, sys

p = "apps/mobile/android/app/build.gradle"
if not os.path.exists(p):
    p = "android/app/build.gradle"
s = open(p).read()

ks_file = os.environ["KEYSTORE_PATH"].replace("\\", "/")
ks_pass = os.environ["KEYSTORE_PASSWORD"]
alias = os.environ.get("KEY_ALIAS", "douzai")

# Replace signingConfigs block to add release
import re
if "signingConfigs {" in s:
    s = re.sub(
        r"signingConfigs\s*\{",
        f'''signingConfigs {{
        release {{
            storeFile file("{ks_file}")
            storePassword "{ks_pass}"
            keyAlias "{alias}"
            keyPassword "{ks_pass}"
        }}''',
        s,
        count=1,
    )

# In buildTypes release, replace debug signingConfig with release
s = s.replace("signingConfig signingConfigs.debug", "signingConfig signingConfigs.release")
open(p, "w").write(s)
print("patched", p, "has release signingConfig:", "signingConfig signingConfigs.release" in s)
