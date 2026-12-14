package com.opexnal.core

object MediaPolicySpec {
  def main(args: Array[String]): Unit = {
    assert(MediaPolicy.valid("image/png", 1024))
    assert(!MediaPolicy.valid("application/x-exe", 1024))
    assert(!MediaPolicy.valid("video/mp4", 1024))
    assert(MediaPolicy.valid("video/mp4", 1024, Some(30)))
  }
}