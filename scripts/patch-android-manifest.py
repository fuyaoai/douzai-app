#!/usr/bin/env python3
"""在 <application 之前插入 Android 11+ 包安装器查询（保证 Manifest schema 顺序合法）"""
import re, xml.etree.ElementTree as ET

p = "apps/mobile/android/app/src/main/AndroidManifest.xml"
s = open(p).read()

if "application/vnd.android.package-archive" not in s:
    queries_block = '''    <queries>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:mimeType="application/vnd.android.package-archive" />
        </intent>
        <intent>
            <action android:name="android.intent.action.INSTALL_PACKAGE" />
            <data android:mimeType="application/vnd.android.package-archive" />
        </intent>
    </queries>
'''
    assert "<application" in s
    s = s.replace("<application", queries_block + "    <application", 1)
    open(p, "w").write(s)

# XML well-formedness check
ET.parse(p)
print("AndroidManifest.xml patched & valid XML; queries before application:", s.find("<queries>") < s.find("<application"))
