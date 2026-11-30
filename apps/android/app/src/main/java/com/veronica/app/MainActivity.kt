package com.veronica.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.veronica.app.ui.VeronicaRoot
import com.veronica.app.ui.theme.VeronicaTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent {
            VeronicaTheme {
                VeronicaRoot()
            }
        }
    }
}
