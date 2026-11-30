package com.veronica.app

import android.app.Application

class VeronicaApp : Application() {
    override fun onCreate() {
        super.onCreate()
        FirebaseBootstrap.initialize(this)
    }
}
